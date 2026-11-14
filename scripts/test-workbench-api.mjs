import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createQaAdmin, qaBaseUrl } from "./qa-admin.mjs";

const base = qaBaseUrl(), prefix = `wb-test-${randomUUID()}`;
const ids = new Set(), accountIds = new Set(), visitorIds = new Set(), studioKeyIds = new Set(), attemptEmails = new Set();
let qa, cookie = "", completed = 0, accountA, accountB, cookieB, visitorA, visitorB, otherProject;
const sessionCookie = response => response.headers.get("set-cookie")?.split(",").find(value => value.trim().startsWith("forge_workbench_session="))?.trim().split(";")[0];
async function req(path, { method = "GET", data, authenticated = true, session = cookie, origin = base.origin, headers = {}, raw } = {}) {
  const response = await fetch(new URL(path, base), {
    method, redirect: "manual", signal: AbortSignal.timeout(30000),
    headers: { ...(authenticated && session ? { Cookie: session } : {}), ...(origin ? { Origin: origin } : {}), ...(data !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
    ...(data !== undefined ? { body: JSON.stringify(data) } : raw !== undefined ? { body: raw } : {}),
  });
  return { status: response.status, body: await response.json().catch(() => null), response };
}
async function expect(path, status, options) {
  const result = await req(path, options);
  assert.equal(result.status, status, `${options?.method || "GET"} ${path}: ${result.status} ${result.body?.error || ""}`);
  return result;
}
async function check(name, work) { await work(); completed++; console.log(`PASS ${name}`); }
async function create(name, extra = {}) {
  const result = await expect("/api/workbench/projects", 201, { method: "POST", data: { name: `${prefix}-${name}`, ...extra } });
  ids.add(result.body.data.id); return result.body.data;
}
const list = query => expect(`/api/workbench/projects?${new URLSearchParams({ q: prefix, ...query })}`, 200);
async function register(suffix, extra = {}) {
  const credentials = { email: `qa_${randomUUID().replaceAll("-", "")}@example.test`, password: randomBytes(24).toString("base64url") + "Aa1!", name: `${prefix}-${suffix}` };
  attemptEmails.add(credentials.email);
  const result = await expect("/api/workbench/auth/register", 201, { method: "POST", authenticated: false, data: credentials, ...extra });
  const account = { ...result.body.data.user, password: credentials.password, claimedProjects: result.body.data.claimedProjects };
  accountIds.add(account.id);
  const session = sessionCookie(result.response); assert.ok(session, "Registration did not set workbench session");
  assert.ok(!("passwordHash" in result.body.data.user)); assert.ok(!("password" in result.body.data.user));
  return { account, session, result };
}
async function legacyFixture() {
  const id=randomUUID(),token=randomBytes(32).toString("hex"),projectId=randomUUID(),sceneId=randomUUID(),shotId=randomUUID(),now=new Date().toISOString();
  visitorIds.add(id);ids.add(projectId);
  await qa.db.execute("INSERT INTO workbench_visitors(id,tokenHash,createdAt) VALUES (?,?,?)",[id,createHash("sha256").update(token).digest("hex"),now]);
  await qa.db.execute("INSERT INTO workbench_projects(id,userId,ownerId,name,description,status,aspectRatio,fps,revision,createdBy,createdAt,updatedAt) VALUES (?,?,NULL,?,'','draft','16:9',24,1,'旧游客',?,?)",[projectId,id,`legacy-owned-${randomUUID()}`,now,now]);
  const position={x:0,y:2.3,z:7.5},target={x:0,y:1,z:0};
  const document={version:2,fps:24,name:"保留的旧场景",backgroundColor:"#10131b",groundColor:"#272a31",showGround:true,showGrid:true,elements:[],shots:[{id:shotId,name:"镜头 01",durationSec:5,aspectRatio:"16:9",position,target,fov:45,rollDeg:0,cameraMove:"static",cameraKeyframes:[{id:randomUUID(),frame:0,position,target,fov:45,interpolation:"smooth"}],actorTracks:[],cameraConstraint:{mode:"free",targetOffset:{x:0,y:1.45,z:0},followOffset:{x:0,y:1.8,z:-4}},locked:false}],activeShotId:shotId,updatedAt:Date.now()};
  await qa.db.execute("INSERT INTO workbench_scenes(id,projectId,name,document,revision,createdAt,updatedAt) VALUES (?,?,?,?,1,?,?)",[sceneId,projectId,document.name,JSON.stringify(document),now,now]);
  return{id,projectId,sceneId,document,cookie:`forge_workbench_visitor=${token}`};
}
try {
  // Prove this app uses the isolated QA DB before public registration writes.
  qa = await createQaAdmin(base);
  await check("independent registrations succeed concurrently",async()=>{
    const results=await Promise.allSettled([register("parallel-left"),register("parallel-right")]);
    for(const result of results)if(result.status==="rejected")throw result.reason;
    const [left,right]=results.map(result=>result.value);
    assert.notEqual(left.account.id,right.account.id);
    await expect("/api/workbench/auth/me",200,{session:left.session});
    await expect("/api/workbench/auth/me",200,{session:right.session});
  });
  const legacy=await legacyFixture();
  await check("independent email registration, session cookie and protected workbench", async () => {
    await expect("/api/workbench/projects",401,{authenticated:false});
    await expect("/api/workbench/auth/me",401,{authenticated:false});
    await expect("/api/workbench/visitor",401,{authenticated:false,method:"POST",data:{}});
    await expect("/api/workbench/projects",401,{session:legacy.cookie});
    await expect("/api/workbench/auth/register",403,{method:"POST",authenticated:false,origin:"",data:{email:"blocked@example.test",password:"Password123!",name:"blocked"}});
    const page=await fetch(new URL("/workbench",base),{redirect:"manual"});assert.equal(page.status,307);assert.ok(page.headers.get("location").includes("/workbench/login"));
    for(const path of ["/workbench/login","/workbench/register"])assert.equal((await fetch(new URL(path,base))).status,200);
    const a=await register("A",{authenticated:true,session:legacy.cookie});accountA=a.account;cookie=a.session;visitorA=accountA.id;
    assert.match(a.result.response.headers.get("set-cookie"),/HttpOnly/i);assert.match(a.result.response.headers.get("set-cookie"),/SameSite=Lax/i);
    assert.equal(accountA.claimedProjects,1);assert.notEqual(accountA.id,legacy.id);
    assert.equal((await expect("/api/workbench/auth/me",200)).body.data.user.id,accountA.id);
  });
  await check("legacy projects are claimed with cookie proof exactly once, never by supplied UUID",async()=>{
    const owned=(await expect(`/api/workbench/projects/${legacy.projectId}`,200)).body.data;
    assert.equal(owned.scenes[0].document.name,legacy.document.name);
    const [rows]=await qa.db.execute("SELECT ownerId,userId FROM workbench_projects WHERE id=?",[legacy.projectId]);
    assert.equal(rows[0].ownerId,accountA.id);assert.equal(rows[0].userId,null);
    const b=await register("B",{authenticated:true,session:legacy.cookie});accountB=b.account;cookieB=b.session;visitorB=accountB.id;
    assert.equal(accountB.claimedProjects,0);
    await expect(`/api/workbench/projects/${legacy.projectId}`,404,{session:cookieB});
    const unclaimed=await legacyFixture();
    const impostor=await register("impostor",{authenticated:true,session:`forge_workbench_visitor=${unclaimed.id}`});
    assert.equal(impostor.account.claimedProjects,0);
    await expect(`/api/workbench/projects/${unclaimed.projectId}`,404,{session:impostor.session});
    const login=await expect("/api/workbench/auth/login",200,{method:"POST",authenticated:false,data:{email:accountB.email,password:accountB.password,userId:unclaimed.id}});
    assert.equal(login.body.data.claimedProjects,0);
    await expect(`/api/workbench/projects/${unclaimed.projectId}`,404,{session:sessionCookie(login.response)});
    const proven=await expect("/api/workbench/auth/login",200,{method:"POST",session:unclaimed.cookie,data:{email:accountB.email,password:accountB.password}});
    assert.equal(proven.body.data.claimedProjects,1);cookieB=sessionCookie(proven.response);
    await expect(`/api/workbench/projects/${unclaimed.projectId}`,200,{session:cookieB});
    const lost=await expect("/api/workbench/auth/login",200,{method:"POST",session:unclaimed.cookie,data:{email:accountA.email,password:accountA.password}});
    assert.equal(lost.body.data.claimedProjects,0);
    assert.equal((await list()).body.pagination.total,0);
    otherProject=(await expect("/api/workbench/projects",201,{method:"POST",session:cookieB,data:{name:`${prefix}-foreign`}})).body.data;ids.add(otherProject.id);
    assert.equal((await list()).body.pagination.total,0);
  });
  await check("email validation, duplicate account, safe login errors and profile isolation",async()=>{
    for(const data of [{email:"not-an-email",password:"Password123!",name:"x"},{email:"valid@example.test",password:"short",name:"x"},{email:"valid@example.test",password:"Password123!",name:" "}])await expect("/api/workbench/auth/register",400,{method:"POST",authenticated:false,data});
    await expect("/api/workbench/auth/register",409,{method:"POST",authenticated:false,data:{email:accountA.email.toUpperCase(),password:accountA.password,name:"duplicate"}});
    const wrong=await expect("/api/workbench/auth/login",401,{method:"POST",authenticated:false,data:{email:accountA.email,password:"WrongPassword123!"}});
    const unknownEmail=`${randomUUID()}@example.test`;attemptEmails.add(unknownEmail);
    const unknown=await expect("/api/workbench/auth/login",401,{method:"POST",authenticated:false,data:{email:unknownEmail,password:"WrongPassword123!"}});assert.equal(wrong.body.error,unknown.body.error);
    await expect("/api/workbench/auth/login",403,{method:"POST",authenticated:false,origin:"https://example.org",data:{email:accountA.email,password:accountA.password}});
    const profile=(await expect("/api/workbench/profile",200)).body.data;assert.equal(profile.id,accountA.id);assert.equal(profile.email,accountA.email);
    const updated=(await expect("/api/workbench/profile",200,{method:"PATCH",data:{name:`${prefix}-profile`,bio:"独立导演台个人资料"}})).body.data;accountA.name=updated.name;
    assert.equal(updated.bio,"独立导演台个人资料");assert.equal(updated.email,accountA.email);
    await expect("/api/workbench/profile",400,{method:"PATCH",data:{email:accountB.email}});
    assert.equal((await expect("/api/workbench/profile",200,{session:cookieB})).body.data.name,accountB.name);
  });
  let project;
  await check("atomic project creation with isolated scene / camera / first-shot document", async () => {
    project = await create("first", { description: "雨夜相遇", aspectRatio: "9:16", createdBy: "forged", fps: 60 });
    assert.equal(project.createdBy, accountA.name); assert.equal(project.fps, 24); assert.equal(project.revision, 1);
    assert.equal(project.sceneCount, 1); assert.equal(project.shotCount, 1); assert.equal(project.scenes.length, 1);
    const scene = project.scenes[0], doc = scene.document;
    assert.equal(scene.projectId, project.id); assert.equal(doc.version, 2); assert.equal(doc.fps, 24);
    assert.deepEqual(doc.elements, []); assert.equal(doc.shots[0].durationSec, 5); assert.equal(doc.shots[0].aspectRatio, "9:16");
    assert.equal(doc.activeShotId, doc.shots[0].id); assert.equal(doc.shots[0].cameraKeyframes[0].frame, 0);
    assert.equal(doc.shots[0].cameraConstraint.mode, "free");
    const other = await create("other");
    assert.notEqual(other.scenes[0].id, scene.id); assert.notEqual(other.scenes[0].document.activeShotId, doc.activeShotId);
    assert.equal(other.scenes[0].document.shots[0].aspectRatio, "16:9");
  });
  await check("account ownership enforced on list/detail/edit/delete and forged user IDs ignored", async () => {
    await expect(`/api/workbench/projects/${otherProject.id}`, 404);
    await expect(`/api/workbench/projects/${otherProject.id}`, 404, { method: "PATCH", data: { revision: 1, name: "hijacked", userId: visitorB } });
    await expect(`/api/workbench/projects/${otherProject.id}`, 404, { method: "DELETE", data: { revision: 1, userId: visitorB } });
    await expect(`/api/workbench/projects/${project.id}`, 404, { session: cookieB });
    const spoofed = (await expect(`/api/workbench/projects?userId=${visitorB}&q=${encodeURIComponent(prefix)}`, 200)).body;
    assert.equal(spoofed.pagination.total, 2); assert.ok(spoofed.data.every(item => item.id !== otherProject.id));
    await expect("/api/workbench/projects", 401, { session: `forge_workbench_visitor=${visitorB}` });
    assert.equal((await expect("/api/workbench/auth/me", 200)).body.data.user.id, visitorA);
    const result = await expect(`/api/workbench/projects/${project.id}`, 200, { method: "PATCH", data: { revision: 1, userId: visitorB } });
    project = result.body.data;
    await expect(`/api/workbench/projects/${project.id}`, 404, { session: cookieB });
    const [owners] = await qa.db.execute("SELECT ownerId FROM workbench_projects WHERE id=?", [project.id]);
    assert.equal(owners[0].ownerId, visitorA);
  });
  await check("strict field validation, bounded JSON and no partial creation on invalid input", async () => {
    const before = (await list()).body.pagination.total;
    for (const input of [{ name: " " }, { name: "x".repeat(121) }, { name: "valid", description: "x".repeat(2001) }, { name: "valid", aspectRatio: "2:1" }, { name: "valid", status: "unknown" }, { name: 123 }, { name: "valid", description: null }]) {
      await expect("/api/workbench/projects", 400, { method: "POST", data: input });
    }
    await expect("/api/workbench/projects", 413, { method: "POST", data: { name: "x".repeat(17000) } });
    await expect("/api/workbench/projects", 400, { method: "POST", raw: "{" });
    await expect("/api/workbench/projects", 415, { method: "POST", raw: "{}", headers: { "Content-Type": "text/plain" } });
    assert.equal((await list()).body.pagination.total, before);
  });
  let editorProject, savedScene, scenePath;
  await check("scene save round-trips actors, geometry, camera keyframes, tracks and multiple shots", async () => {
    editorProject = await create("editor");
    savedScene = editorProject.scenes[0];
    scenePath = `/api/workbench/projects/${editorProject.id}/scenes/${savedScene.id}`;
    assert.deepEqual((await expect(scenePath, 200)).body.data, savedScene);
    const document = structuredClone(savedScene.document);
    document.name = "  开场预演  "; document.updatedAt = 0;
    const actor = { id: "actor-main", kind: "actor", name: "主角", transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }, color: "#4f8ef7", visible: true, locked: false, poseId: "walk", actorModelId: "director-rig-v1", bodyType: "standard", heightM: 1.72 };
    const box = { id: "prop-box", kind: "box", name: "道具", transform: { position: { x: 3, y: 0, z: 1 }, rotation: { x: 0, y: 45, z: 0 }, scale: { x: 1, y: 2, z: 1 } }, color: "#e0524d", visible: true, locked: false };
    document.elements = [actor, box];
    const shot = document.shots[0];
    shot.cameraKeyframes.push({ id: "key-end", frame: 96, position: { x: 4, y: 2, z: 6 }, target: { x: 1, y: 1, z: 0 }, fov: 50, interpolation: "ease-out" });
    shot.actorTracks = [{ id: "track-main", elementId: actor.id, startFrame: 0, endFrame: 119, points: [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }], interpolation: "smooth", orientToPath: true, motion: "walk" }];
    shot.cameraConstraint = { mode: "follow", targetElementId: actor.id, targetOffset: { x: 0, y: 1.45, z: 0 }, followOffset: { x: 0, y: 1.8, z: -4 } };
    document.shots.push({ ...structuredClone(shot), id: "shot-second", name: "镜头 02", cameraMove: "orbit", notes: "绕角色拍摄" });
    document.activeShotId = "shot-second";
    savedScene = (await expect(scenePath, 200, { method: "PATCH", data: { revision: savedScene.revision, document, userId: visitorB } })).body.data;
    assert.equal(savedScene.revision, 2); assert.equal(savedScene.name, "开场预演"); assert.equal(savedScene.document.name, "开场预演"); assert.ok(savedScene.document.updatedAt > 0);
    assert.deepEqual(savedScene.document.elements, document.elements); assert.deepEqual(savedScene.document.shots, document.shots); assert.equal(savedScene.document.activeShotId, document.activeShotId);
    assert.deepEqual((await expect(scenePath, 200)).body.data, savedScene);
    editorProject = (await expect(`/api/workbench/projects/${editorProject.id}`, 200)).body.data;
    assert.equal(editorProject.revision, 2); assert.equal(editorProject.shotCount, 2); assert.equal(editorProject.sceneCount, 1);
    assert.equal((await list({ q: `${prefix}-editor` })).body.data[0].shotCount, 2);
    const [owner] = await qa.db.execute("SELECT ownerId FROM workbench_projects WHERE id=?", [editorProject.id]);
    assert.equal(owner[0].ownerId, visitorA);
  });
  await check("scene endpoints enforce account session, Origin and parent/scene ownership", async () => {
    await expect(scenePath, 401, { authenticated: false });
    await expect(scenePath, 401, { headers: { Authorization: "Bearer test-token" } });
    await expect(scenePath, 404, { session: cookieB });
    await expect(scenePath, 404, { method: "PATCH", session: cookieB, data: { revision: savedScene.revision, document: savedScene.document, userId: visitorA } });
    await expect(`${scenePath}?userId=${visitorA}`, 404, { session: cookieB });
    await expect(scenePath, 403, { method: "PATCH", origin: "", data: { revision: savedScene.revision, document: savedScene.document } });
    await expect(`/api/workbench/projects/${otherProject.id}/scenes/${savedScene.id}`, 404);
    await expect(`/api/workbench/projects/${editorProject.id}/scenes/${otherProject.scenes[0].id}`, 404);
    await expect(`/api/workbench/projects/${project.id}/scenes/${savedScene.id}`, 404);
    await expect(`/api/workbench/projects/${editorProject.id}/scenes/missing`, 404);
  });
  await check("scene structural, semantic and resource-bound validation preserves the saved revision", async () => {
    const mutations = [
      document => { document.unrecognized = true; },
      document => { document.version = 1; },
      document => { document.fps = 60; },
      document => { document.name = " "; },
      document => { document.activeShotId = "missing"; },
      document => { document.shots = []; },
      document => { document.shots[1].id = document.shots[0].id; },
      document => { document.elements[1].id = document.elements[0].id; },
      document => { document.elements[0].kind = "script"; },
      document => { document.elements[0].transform.position.x = null; },
      document => { document.elements[0].transform.position.x = 1000000000; },
      document => { document.elements[0].transform.scale.x = 0; },
      document => { document.elements[0].transform.scale.x = 10000; },
      document => { document.elements[0].heightM = 10000; },
      document => { document.elements[0].color = "invalid"; },
      document => { document.elements[1].kind = "crowd"; document.elements[1].rows = 200; document.elements[1].columns = 200; },
      document => { document.shots[0].durationSec = 601; },
      document => { document.shots[0].fov = 1; },
      document => { document.shots[0].cameraKeyframes = []; },
      document => { document.shots[0].cameraKeyframes[1].frame = 999; },
      document => { document.shots[0].cameraKeyframes[1].frame = 0; },
      document => { document.shots[0].cameraKeyframes[1].id = document.shots[0].cameraKeyframes[0].id; },
      document => { document.shots[0].cameraConstraint.targetElementId = "missing"; },
      document => { document.shots[0].actorTracks[0].elementId = "prop-box"; },
      document => { document.shots[0].actorTracks[0].endFrame = 999; },
      document => { document.shots[0].actorTracks[0].points = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]; },
      document => { document.shots[0].actorTracks.push(structuredClone(document.shots[0].actorTracks[0])); },
      document => { document.elements = Array.from({ length: 501 }, (_, index) => ({ ...document.elements[1], id: `box-${index}` })); },
      document => { document.elements = Array(20000).fill(null); },
      document => { document.shots[0].cameraKeyframes = Array(10000).fill(null); },
      document => { document.shots[0].actorTracks = Array(5000).fill(null); },
    ];
    for (const mutate of mutations) {
      const document = structuredClone(savedScene.document); mutate(document);
      await expect(scenePath, 400, { method: "PATCH", data: { revision: savedScene.revision, document } });
    }
    await expect(scenePath, 400, { method: "PATCH", data: { document: savedScene.document } });
    await expect(scenePath, 400, { method: "PATCH", raw: "{" });
    await expect(scenePath, 415, { method: "PATCH", raw: "{}", headers: { "Content-Type": "text/plain" } });
    await expect(scenePath, 413, { method: "PATCH", data: { revision: savedScene.revision, document: { oversized: "x".repeat(2 * 1024 * 1024) } } });
    assert.deepEqual((await expect(scenePath, 200)).body.data, savedScene);
    assert.equal((await expect(`/api/workbench/projects/${editorProject.id}`, 200)).body.data.revision, editorProject.revision);
  });
  await check("scene concurrency rejects stale writes and keeps parent metadata revision synchronized", async () => {
    const results = await Promise.all(["导演视角 A", "导演视角 B"].map(name => req(scenePath, { method: "PATCH", data: { revision: savedScene.revision, document: { ...savedScene.document, name } } })));
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    savedScene = (await expect(scenePath, 200)).body.data;
    assert.equal(savedScene.revision, 3);
    assert.ok(["导演视角 A", "导演视角 B"].includes(savedScene.name));
    await expect(scenePath, 409, { method: "PATCH", data: { revision: 2, document: savedScene.document } });
    await expect(`/api/workbench/projects/${editorProject.id}`, 409, { method: "PATCH", data: { revision: 2, description: "stale metadata" } });
    editorProject = (await expect(`/api/workbench/projects/${editorProject.id}`, 200)).body.data;
    assert.equal(editorProject.revision, 3);
    await expect(`/api/workbench/projects/${editorProject.id}`, 200, { method: "DELETE", data: { revision: editorProject.revision } });
    ids.delete(editorProject.id);
    await expect(scenePath, 404);
    await expect(scenePath, 404, { method: "PATCH", data: { revision: savedScene.revision, document: savedScene.document } });
  });
  await check("pagination, stable order, name/description search and status filter", async () => {
    for (let i = 0; i < 14; i++) await create(`paging-${String(i).padStart(2, "0")}`, { status: i % 2 ? "active" : "draft", description: i === 13 ? `${prefix}-unique-description` : "" });
    const first = (await list({ pageSize: "12" })).body, second = (await list({ page: "2", pageSize: "12" })).body;
    assert.equal(first.pagination.total, 16); assert.equal(first.data.length, 12); assert.equal(second.data.length, 4);
    assert.equal(new Set([...first.data, ...second.data].map(item => item.id)).size, 16);
    assert.ok(first.data.every(item => !("scenes" in item) && !("document" in item) && item.sceneCount === 1 && item.shotCount === 1));
    assert.deepEqual((await list({ pageSize: "12" })).body.data.map(item => item.id), first.data.map(item => item.id));
    const active = (await list({ status: "active" })).body;
    assert.equal(active.pagination.total, 7); assert.ok(active.data.every(item => item.status === "active"));
    const description = (await list({ q: `${prefix}-unique-description` })).body;
    assert.equal(description.pagination.total, 1);
    assert.equal((await list({ page: "9999" })).body.pagination.page, 2);
    const empty = (await list({ q: `${prefix}-missing`, page: "9999" })).body;
    assert.equal(empty.pagination.total, 0); assert.equal(empty.pagination.page, 1); assert.equal(empty.data.length, 0);
  });
  await check("literal SQL wildcards and invalid query bounds", async () => {
    await create("literal-%_!");
    const found = (await list({ q: `${prefix}-literal-%_!` })).body;
    assert.equal(found.pagination.total, 1);
    for (const query of ["page=0", "page=1.5", "pageSize=101", "pageSize=-1", "status=unknown", `q=${"x".repeat(201)}`]) await expect(`/api/workbench/projects?${query}`, 400);
  });
  await check("metadata update, archive and scene preservation", async () => {
    const before = project.scenes;
    project = (await expect(`/api/workbench/projects/${project.id}`, 200, { method: "PATCH", data: { revision: project.revision, name: `${prefix}-renamed`, status: "archived", description: "已完成的预演准备", aspectRatio: "1:1", createdAt: "forged", scenes: [] } })).body.data;
    assert.equal(project.revision, 3); assert.equal(project.status, "archived"); assert.equal(project.aspectRatio, "1:1");
    assert.notEqual(project.createdAt, "forged"); assert.deepEqual(project.scenes, before);
    assert.equal((await list({ status: "archived" })).body.pagination.total, 1);
    await expect(`/api/workbench/projects/${project.id}`, 400, { method: "PATCH", data: { name: "missing-version" } });
    await expect(`/api/workbench/projects/${project.id}`, 409, { method: "PATCH", data: { revision: 1, name: "stale" } });
    await expect(`/api/workbench/projects/${project.id}`, 409, { method: "DELETE", data: { revision: 1 } });
  });
  await check("concurrent edits protect revisions without overwriting scene data", async () => {
    const results = await Promise.all(["left", "right"].map(name => req(`/api/workbench/projects/${project.id}`, { method: "PATCH", data: { revision: 3, description: name } })));
    assert.deepEqual(results.map(item => item.status).sort(), [200, 409]);
    project = (await expect(`/api/workbench/projects/${project.id}`, 200)).body.data;
    assert.equal(project.revision, 4); assert.equal(project.scenes.length, 1);
  });
  await check("deletion cascades to scenes and missing records return 404", async () => {
    await expect(`/api/workbench/projects/${project.id}`, 400, { method: "DELETE", data: { revision: "3" } });
    await expect(`/api/workbench/projects/${project.id}`, 200, { method: "DELETE", data: { revision: project.revision } });
    const [remaining] = await qa.db.execute("SELECT COUNT(*) total FROM workbench_scenes WHERE projectId=?", [project.id]);
    assert.equal(remaining[0].total, 0); ids.delete(project.id);
    await expect(`/api/workbench/projects/${project.id}`, 404);
    await expect(`/api/workbench/projects/${project.id}`, 404, { method: "PATCH", data: { revision: 3, name: "missing" } });
    await expect(`/api/workbench/projects/${project.id}`, 404, { method: "DELETE", data: { revision: 3 } });
  });
  let adminCookie, writeToken, readToken, foreignToken, writerId, readerId, agentProject, agentPath, agentScene, visitorScenePath, sceneTag;
  const bearer=(token=writeToken)=>({Authorization:`Bearer ${token}`});
  async function agentExpect(path,status,options={}){return expect(path,status,{authenticated:false,origin:"",...options,headers:{...bearer(),...options.headers}});}
  await check("per-account workbench tokens, redacted management and cross-module rejection",async()=>{
    const login=await expect("/api/studio/auth/login",200,{method:"POST",authenticated:false,data:{username:qa.username,password:qa.password}});adminCookie=login.response.headers.get("set-cookie").split(";")[0];
    const studio=(await expect("/api/studio/agent-keys",201,{method:"POST",session:adminCookie,data:{name:prefix,permission:"write",expiresInDays:30}})).body.data;studioKeyIds.add(studio.key.id);
    await expect("/api/workbench/projects",401,{session:adminCookie});await expect("/api/workbench/profile",401,{session:adminCookie});
    await expect("/api/workbench/agent-keys",401,{authenticated:false});
    for(const permission of ["write","read"]){const value=(await expect("/api/workbench/agent-keys",201,{method:"POST",data:{name:`${prefix}-${permission}`,permission,expiresInDays:30}})).body.data;assert.match(value.token,/^fg_workbench_[a-f0-9]{64}$/);if(permission==="write"){writeToken=value.token;writerId=value.key.id;}else{readToken=value.token;readerId=value.key.id;}}
    const foreign=(await expect("/api/workbench/agent-keys",201,{method:"POST",session:cookieB,data:{name:prefix+"-foreign",permission:"write",expiresInDays:30}})).body.data;foreignToken=foreign.token;
    const keys=(await expect("/api/workbench/agent-keys",200)).body.data;assert.equal(keys.length,2);assert.ok(keys.every(k=>!("token"in k)&&!("tokenHash"in k)&&k.id!==foreign.key.id));
    await expect(`/api/workbench/agent-keys/${writerId}`,404,{method:"DELETE",session:cookieB});
    await expect("/api/workbench/agent-keys",403,{method:"POST",origin:"",data:{name:"blocked",permission:"write",expiresInDays:30}});
    agentProject=await create("agent-connect");agentScene=agentProject.scenes[0];agentPath=`/api/workbench/agent/projects/${agentProject.id}/scene`;visitorScenePath=`/api/workbench/projects/${agentProject.id}/scenes/${agentScene.id}`;
    assert.deepEqual((await agentExpect(agentPath,200)).body.data,agentScene);await agentExpect(agentPath,200,{headers:bearer(readToken)});
    await agentExpect(agentPath,401,{headers:bearer(studio.token)});
    for(const token of [writeToken,readToken])await expect("/api/studio/scripts?pageSize=1",401,{authenticated:false,headers:bearer(token)});
    await expect(agentPath,401,{authenticated:false});await expect(agentPath,401);await expect(agentPath,401,{session:adminCookie});
    await agentExpect(agentPath,403,{method:"PATCH",headers:bearer(readToken),data:{revision:agentScene.revision,document:agentScene.document}});
    await agentExpect(agentPath,404,{headers:bearer(foreignToken)});
    await agentExpect(`/api/workbench/agent/projects/${otherProject.id}/scene`,404);
    await agentExpect(`/api/workbench/agent/projects/${otherProject.id}/scene`,200,{headers:bearer(foreignToken)});
  });
  await check("scene-only Agent scope denies project queries and administration",async()=>{
    for(const path of ["/api/workbench/agent/projects","/api/workbench/agent",`/api/workbench/agent/projects/${agentProject.id}`]){await agentExpect(path,404);await agentExpect(path,404,{method:"POST",data:{name:"blocked"}});}
    for(const method of ["POST","PUT","DELETE"])await agentExpect(agentPath,405,{method,data:{revision:1}});
    for(const path of ["/api/workbench/projects",`/api/workbench/projects/${agentProject.id}`,"/api/workbench/profile","/api/workbench/agent-keys"])await agentExpect(path,401);
    await agentExpect("/api/workbench/projects",401,{method:"POST",data:{name:"blocked"}});
    await agentExpect(`/api/workbench/projects/${agentProject.id}`,401,{method:"PATCH",data:{revision:1,name:"blocked"}});
    await agentExpect(`/api/workbench/projects/${agentProject.id}`,401,{method:"DELETE",data:{revision:1}});
    await agentExpect(agentPath,400,{method:"PATCH",data:{revision:1,document:agentScene.document,name:"blocked",ownerId:visitorB}});
    await agentExpect(`/api/workbench/agent/projects/${randomUUID()}/scene`,404);
  });
  await check("owned conditional scene reads use ETag without leaking other accounts",async()=>{
    const first=await expect(visitorScenePath,200);sceneTag=first.response.headers.get("etag");assert.equal(sceneTag,`"scene:${agentScene.id}:${agentScene.revision}"`);
    const unchanged=await expect(visitorScenePath,304,{headers:{"If-None-Match":sceneTag}});assert.equal(unchanged.body,null);assert.match(unchanged.response.headers.get("cache-control"),/no-store/);
    await expect(visitorScenePath,304,{headers:{"If-None-Match":`"other", W/${sceneTag}`}});await expect(visitorScenePath,304,{headers:{"If-None-Match":"*"}});
    await expect(visitorScenePath,404,{session:cookieB,headers:{"If-None-Match":sceneTag}});await expect(visitorScenePath,401,{authenticated:false,headers:{"If-None-Match":"*"}});
    await agentExpect(agentPath,304,{headers:{"If-None-Match":sceneTag}});await agentExpect(agentPath,404,{headers:{...bearer(foreignToken),"If-None-Match":sceneTag}});
    const document=structuredClone(agentScene.document);document.name="Agent搭建的客厅";document.elements=[{id:"agent-table",kind:"table",name:"客厅桌子",transform:{position:{x:1,y:0,z:-2},rotation:{x:0,y:30,z:0},scale:{x:2,y:1,z:1}},color:"#987654",visible:true,locked:false}];
    agentScene=(await agentExpect(agentPath,200,{method:"PATCH",data:{revision:agentScene.revision,document}})).body.data;assert.equal(agentScene.revision,2);
    assert.deepEqual((await expect(visitorScenePath,200,{headers:{"If-None-Match":sceneTag}})).body.data,agentScene);
    const [owner]=await qa.db.execute("SELECT ownerId,userId FROM workbench_projects WHERE id=?",[agentProject.id]);assert.equal(owner[0].ownerId,accountA.id);assert.equal(owner[0].userId,null);
  });
  await check("Agent and browser concurrency preserves ownership and rejects stale versions",async()=>{
    const invalid=structuredClone(agentScene.document);invalid.activeShotId="missing";await agentExpect(agentPath,400,{method:"PATCH",data:{revision:2,document:invalid}});
    const results=await Promise.all([req(agentPath,{method:"PATCH",authenticated:false,origin:"",headers:bearer(),data:{revision:2,document:{...agentScene.document,name:"Agent并发"}}}),req(visitorScenePath,{method:"PATCH",data:{revision:2,document:{...agentScene.document,name:"浏览器并发"}}})]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);agentScene=(await agentExpect(agentPath,200)).body.data;assert.equal(agentScene.revision,3);
    await agentExpect(agentPath,409,{method:"PATCH",data:{revision:2,document:agentScene.document}});
    await agentExpect(`/api/workbench/agent/projects/${otherProject.id}/scene`,404,{method:"PATCH",data:{revision:1,document:agentScene.document}});
    assert.equal((await expect(`/api/workbench/projects/${otherProject.id}`,200,{session:cookieB})).body.data.scenes[0].revision,1);
  });
  await check("Agent key expiry, revoke and missing scenes never create replacement data",async()=>{
    await qa.db.execute("DELETE FROM workbench_scenes WHERE projectId=?",[agentProject.id]);await agentExpect(agentPath,404);await agentExpect(agentPath,404,{method:"PATCH",data:{revision:3,document:agentScene.document}});
    const [count]=await qa.db.execute("SELECT COUNT(*) total FROM workbench_scenes WHERE projectId=?",[agentProject.id]);assert.equal(count[0].total,0);
    await qa.db.execute("UPDATE workbench_agent_keys SET expiresAt=? WHERE id=?",["2000-01-01T00:00:00.000Z",readerId]);await agentExpect(agentPath,401,{headers:bearer(readToken)});
    await expect(`/api/workbench/agent-keys/${writerId}`,200,{method:"DELETE"});await agentExpect(agentPath,401);
  });
  await check("password rotation, logout and session separation from Studio",async()=>{
    const second=await expect("/api/workbench/auth/login",200,{method:"POST",authenticated:false,data:{email:accountA.email,password:accountA.password,remember:true}});const secondCookie=sessionCookie(second.response),oldCookie=cookie;
    await expect("/api/workbench/auth/password",400,{method:"POST",data:{currentPassword:"WrongPassword123!",newPassword:"NewPassword123!"}});
    const newPassword=randomBytes(24).toString("base64url")+"Bb2!";
    const changed=await expect("/api/workbench/auth/password",200,{method:"POST",data:{currentPassword:accountA.password,newPassword}});cookie=sessionCookie(changed.response);assert.ok(cookie);assert.notEqual(cookie,oldCookie);
    await expect("/api/workbench/auth/me",401,{session:oldCookie});await expect("/api/workbench/auth/me",401,{session:secondCookie});await expect("/api/workbench/auth/me",200);
    await expect("/api/workbench/auth/login",401,{method:"POST",authenticated:false,data:{email:accountA.email,password:accountA.password}});accountA.password=newPassword;
    await expect("/api/workbench/auth/logout",403,{method:"POST",origin:"",data:{}});
    await expect("/api/workbench/auth/logout",200,{method:"POST",data:{}});await expect("/api/workbench/auth/me",401);
    const again=await expect("/api/workbench/auth/login",200,{method:"POST",authenticated:false,data:{email:accountA.email.toUpperCase(),password:newPassword}});cookie=sessionCookie(again.response);await expect("/api/workbench/auth/me",200);
    await expect("/api/studio/auth/me",200,{session:adminCookie});await expect("/api/studio/scripts",401); // Workbench account does not become Studio admin.
  });
  await check("disabled accounts cannot use existing sessions or Agent tokens",async()=>{
    await qa.db.execute("UPDATE workbench_users SET isActive=0 WHERE id=?",[accountB.id]);
    try {
      await expect("/api/workbench/profile",401,{session:cookieB});
      await agentExpect(`/api/workbench/agent/projects/${otherProject.id}/scene`,401,{headers:bearer(foreignToken)});
    } finally { await qa.db.execute("UPDATE workbench_users SET isActive=1 WHERE id=?",[accountB.id]); }
  });
  await check("login throttling is independent and bounded",async()=>{
    const email=`unknown-${randomUUID()}@example.test`;
    for(let i=0;i<10;i++)await expect("/api/workbench/auth/login",401,{method:"POST",authenticated:false,data:{email,password:"WrongPassword123!"}});
    await expect("/api/workbench/auth/login",429,{method:"POST",authenticated:false,data:{email,password:"WrongPassword123!"}});
    await qa.db.execute("DELETE FROM workbench_auth_attempts WHERE `key`=?",[createHash("sha256").update("login:"+email).digest("hex")]);
  });
  console.log(`Workbench API: ${completed} groups passed.`);
}finally{
  if(qa){try{
    for(const id of studioKeyIds)await qa.db.execute("DELETE FROM studio_agent_keys WHERE id=?",[id]);
    for(const id of accountIds)await qa.db.execute("DELETE FROM workbench_users WHERE id=?",[id]);
    for(const id of ids)await qa.db.execute("DELETE FROM workbench_projects WHERE id=?",[id]);
    for(const id of visitorIds)await qa.db.execute("DELETE FROM workbench_visitors WHERE id=?",[id]);
    for(const email of attemptEmails)for(const kind of ["login","register"])await qa.db.execute("DELETE FROM workbench_auth_attempts WHERE `key`=?",[createHash("sha256").update(kind+":"+email).digest("hex")]);
    await qa.db.execute("DELETE FROM studio_activities WHERE actor=?",[qa.name]);await qa.db.execute("DELETE FROM activities WHERE actor=?",[qa.name]);
  }finally{await qa.cleanup();}}
}
