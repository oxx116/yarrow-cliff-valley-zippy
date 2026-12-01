import { n as createServerFn } from "./ssr.mjs";
import { t as createSsrRpc } from "./createSsrRpc-D75-wYbG.mjs";
import { t as authMiddleware } from "./middleware-BY4uWNcV.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/notes-9Vx0l7_R.js
var listNotes = createServerFn({ method: "GET" }).middleware([authMiddleware]).handler(createSsrRpc("9893a21cecf9328291c97894ea74488705ec15ba3d1f7ca6fc87d219049cfd2c"));
var getNote = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(createSsrRpc("255b13ac911579347c5713dd351fab276b77a09b7b8458f17d7b82836d951ae2"));
var saveNote = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const title = String(body.title ?? "").trim();
	if (!title) throw new Error("请填写标题");
	const content = String(body.content ?? "").trim();
	const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
	return {
		id: body.id != null ? Number(body.id) : null,
		title,
		content,
		publishedAt
	};
}).handler(createSsrRpc("d3826788380753f55a2590d4f171c267b0cdeb4d3645de9dbeedaaa908c0ea3e"));
var deleteNote = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(createSsrRpc("8c350fde04f578d8874eb0eea84945499e78d41e154a13e3a1ea907ccb2cf963"));
var listPosts = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const limit = Number(input?.limit ?? 10);
	return { limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 1), 100) : 10 };
}).handler(createSsrRpc("138cd9834155f0134e2c10f9bdef98ce176880923ac9dac12facf5679673285c"));
var getPost = createServerFn({ method: "GET" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(createSsrRpc("b76ee9a4a7534124df077920b365cde484f6867eac4a76967404291af285b443"));
var savePost = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const body = input;
	const content = String(body.content ?? "").trim();
	if (!content) throw new Error("请填写内容");
	const publishedAt = body.publishedAt ? String(body.publishedAt) : null;
	return {
		id: body.id != null ? Number(body.id) : null,
		content,
		publishedAt,
		quoteId: body.quoteId != null && Number.isFinite(Number(body.quoteId)) ? Number(body.quoteId) : null,
		quoteKind: body.quoteKind === "note" || body.quoteKind === "post" ? body.quoteKind : null
	};
}).handler(createSsrRpc("9b066d5ca6cf4e604d7a675c47bc4218dc4de504d4640d96efda028650b1244e"));
var deletePost = createServerFn({ method: "POST" }).middleware([authMiddleware]).validator((input) => {
	const id = Number(input?.id);
	if (!Number.isFinite(id)) throw new Error("无效 ID");
	return { id };
}).handler(createSsrRpc("686543df040bfc0465c69f2f0200a4cdb5bad0b8d3f1d4282ef09cb3197e4a51"));
//#endregion
export { listNotes as a, savePost as c, getPost as i, deletePost as n, listPosts as o, getNote as r, saveNote as s, deleteNote as t };
