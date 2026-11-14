import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import nextEnv from "@next/env";
import { ensureTunnel } from "./db-tunnel.mjs";

nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() { console.error("本地环境配置加载失败。"); } });
const tables = ["workbench_users", "workbench_sessions", "workbench_agent_keys", "workbench_auth_attempts", "workbench_visitors", "workbench_projects", "workbench_scenes"];
const controller = new AbortController();
const stop = () => controller.abort();
process.on("SIGINT", stop); process.on("SIGTERM", stop);
let connection, tunnel, locked = false, lock;
try {
  if (!process.env.MYSQL_DATABASE || !process.env.MYSQL_USER || process.env.MYSQL_PASSWORD === undefined) throw new Error("MySQL 配置不完整。");
  const schema = JSON.parse(await readFile(new URL("../src/lib/mysql-schema.json", import.meta.url), "utf8"));
  const statements = tables.map(table => {
    const matches = schema.filter(sql => sql.startsWith(`CREATE TABLE IF NOT EXISTS ${table} (`));
    if (matches.length !== 1) throw new Error("工作台表声明不完整。");
    return matches[0];
  });
  tunnel = await ensureTunnel({ signal: controller.signal });
  connection = await mysql.createConnection({
    host: process.env.MYSQL_HOST || "127.0.0.1", port: Number(process.env.MYSQL_PORT || (process.env.DB_TUNNEL_HOST ? 13306 : 3306)),
    user: process.env.MYSQL_USER, password: process.env.MYSQL_PASSWORD, database: process.env.MYSQL_DATABASE,
    charset: "utf8mb4", timezone: "Z", connectTimeout: 10000, multipleStatements: false,
    ...(process.env.MYSQL_SSL === "true" ? { ssl: { rejectUnauthorized: true, ...(process.env.MYSQL_SSL_CA_FILE ? { ca: await readFile(process.env.MYSQL_SSL_CA_FILE, "utf8") } : {}) } } : {}),
  });
  const [target] = await connection.query("SELECT DATABASE() name");
  if (target[0].name !== process.env.MYSQL_DATABASE) throw new Error("数据库目标不匹配。");
  lock = `forge_schema_${process.env.MYSQL_DATABASE.slice(0, 40)}`;
  const [result] = await connection.execute("SELECT GET_LOCK(?,30) acquired", [lock]);
  if (result[0].acquired !== 1) throw new Error("数据库建表锁超时。");
  locked = true;
  for (const sql of statements) {
    if (controller.signal.aborted) throw new Error("建表已取消。");
    await connection.query(sql);
  }
  const [visitorColumn] = await connection.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND COLUMN_NAME='userId'");
  if (!visitorColumn.length) {
    const [legacy] = await connection.query("SELECT COUNT(*) total FROM workbench_projects");
    if (legacy[0].total) throw new Error("旧工作台项目尚未分配游客归属，停止迁移以保留现有数据。");
    await connection.query("ALTER TABLE workbench_projects ADD COLUMN userId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL AFTER id,ADD INDEX workbench_user_updated(userId,updatedAt,id),ADD INDEX workbench_user_status(userId,status,updatedAt,id),ADD CONSTRAINT fk_workbench_project_visitor FOREIGN KEY(userId) REFERENCES workbench_visitors(id) ON DELETE CASCADE");
  }
  const [accountOwner] = await connection.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND COLUMN_NAME='ownerId'");
  if (!accountOwner.length) await connection.query("ALTER TABLE workbench_projects ADD COLUMN ownerId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER userId");
  const [legacyNullability] = await connection.execute("SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND COLUMN_NAME='userId'");
  if (legacyNullability[0]?.IS_NULLABLE !== "YES") await connection.query("ALTER TABLE workbench_projects MODIFY COLUMN userId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL");
  for (const [name, expression] of [["workbench_owner_updated", "ownerId,updatedAt,id"], ["workbench_owner_status", "ownerId,status,updatedAt,id"]]) {
    const [index] = await connection.execute("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND INDEX_NAME=? LIMIT 1", [name]);
    if (!index.length) await connection.query(`ALTER TABLE workbench_projects ADD INDEX ${name}(${expression})`);
  }
  const [accountConstraint] = await connection.execute("SELECT CONSTRAINT_NAME FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND CONSTRAINT_NAME='fk_workbench_project_owner'");
  if (!accountConstraint.length) await connection.query("ALTER TABLE workbench_projects ADD CONSTRAINT fk_workbench_project_owner FOREIGN KEY(ownerId) REFERENCES workbench_users(id) ON DELETE CASCADE");
  const [identityConstraint] = await connection.execute("SELECT CONSTRAINT_NAME FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND CONSTRAINT_NAME='workbench_project_identity'");
  if (!identityConstraint.length) await connection.query("ALTER TABLE workbench_projects ADD CONSTRAINT workbench_project_identity CHECK(ownerId IS NOT NULL OR userId IS NOT NULL)");
  const [foreignKeys] = await connection.execute("SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='workbench_scenes' AND CONSTRAINT_NAME='fk_workbench_scene_project'");
  if (foreignKeys[0]?.DELETE_RULE !== "CASCADE") throw new Error("场景级联删除约束未就绪。");
  const [owners] = await connection.execute("SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND CONSTRAINT_NAME='fk_workbench_project_visitor'");
  if (owners[0]?.DELETE_RULE !== "CASCADE") throw new Error("项目游客归属外键未就绪。");
  const [accountOwners] = await connection.execute("SELECT DELETE_RULE FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='workbench_projects' AND CONSTRAINT_NAME='fk_workbench_project_owner'");
  if (accountOwners[0]?.DELETE_RULE !== "CASCADE") throw new Error("项目账户归属外键未就绪。");
  console.log(`工作台数据表已就绪，数据库：${target[0].name}`);
  for (const table of tables) {
    // Identifiers come only from the fixed whitelist above.
    const [count] = await connection.query(`SELECT COUNT(*) total FROM ${table}`);
    console.log(`${table}：${count[0].total} 条记录`);
  }
  console.log("独立账户、会话、Agent Token 和项目归属已就绪；旧游客项目原样保留，登录后凭旧浏览器身份认领。未修改 Studio 业务表或插入演示数据。");
} catch (error) {
  const code = typeof error?.code === "string" && /^[A-Z0-9_]{1,60}$/.test(error.code) ? error.code : "";
  console.error(code ? `工作台建表失败（${code}）。` : error instanceof Error && !error.sql ? error.message : "工作台建表失败，请检查数据库配置。");
  process.exitCode = 1;
} finally {
  if (connection) {
    if (locked) await connection.execute("SELECT RELEASE_LOCK(?)", [lock]).catch(() => {});
    connection.destroy();
  }
  await tunnel?.close();
  process.removeListener("SIGINT", stop); process.removeListener("SIGTERM", stop);
}
