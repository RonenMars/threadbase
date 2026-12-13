// In-memory GitHub with the same interface as createClient(). No network.
export function fakeGitHub() {
  const db = {
    issues: [], comments: new Map(), edges: [], pulls: new Map(), releases: new Map(), history: new Set(),
    projects: [], items: [], labels: new Set(), writes: [], fail: new Map(),
    // Repositories exist and are active unless set here: null = missing, or fields to override.
    repoMeta: new Map(), ownedRepos: [],
  };
  let seq = 100;
  const next = () => (seq += 1);
  const copy = (x) => structuredClone(x);
  const find = (repo, n) => {
    const i = db.issues.find((x) => x.repo === repo && x.number === n);
    if (!i) throw Object.assign(new Error(`404 ${repo}#${n}`), { notFound: true });
    return i;
  };
  const project = (id) => db.projects.find((p) => p.id === id);
  let fieldIds = 0;
  const field = (f) => ({
    id: `F${(fieldIds += 1)}`,
    databaseId: fieldIds,
    name: f.name,
    dataType: f.dataType,
    ...(f.options ? { options: f.options.map((o) => ({ id: `O-${o.name}`, ...o })) } : {}),
  });

  const api = {
    owner: "RonenMars",
    getIssue: (repo, n) => copy(find(repo, n)),
    listQaIssues: (repo) => copy(db.issues.filter((i) => i.repo === repo && i.labels.includes("tb-qa"))),
    createIssue(repo, { title, body, labels }) {
      const number = next();
      const issue = { repo, number, id: number * 10, nodeId: `I_${number}`, title, body, labels: [...labels], state: "open", author: "RonenMars", url: `https://github.com/RonenMars/${repo}/issues/${number}` };
      db.issues.push(issue);
      return copy(issue);
    },
    updateIssue(repo, n, patch) {
      Object.assign(find(repo, n), patch);
      return copy(find(repo, n));
    },
    addLabels: (repo, n, labels) => find(repo, n).labels.push(...labels),
    getRepo(repo) {
      const meta = db.repoMeta.get(repo);
      if (meta === null) return null;
      return { name: repo, archived: false, openIssues: db.issues.filter((i) => i.repo === repo && i.state === "open").length, ...meta };
    },
    listRepos: () => copy(db.ownedRepos),
    // An issue with `pr: true` stands for an open pull request, which the issues list also returns.
    listOpenIssues: (repo) => copy(db.issues.filter((i) => i.repo === repo && i.state === "open").map((i) => ({ ...i, pr: Boolean(i.pr) }))),
    hasLabel: (repo, name) => db.labels.has(`${repo}:${name}`),
    ensureLabel(repo, name) {
      const had = db.labels.has(`${repo}:${name}`);
      db.labels.add(`${repo}:${name}`);
      return !had;
    },
    listComments: (repo, n) => copy(db.comments.get(`${repo}#${n}`) ?? []),
    listBlockedBy: (repo, n) =>
      db.edges.filter((e) => e.from === `${repo}#${n}`).map((e) => {
        const [r, num] = e.to.split("#");
        const i = find(r, Number(num));
        return { repo: r, owner: "RonenMars", number: i.number, id: i.id, state: i.state };
      }),
    addBlockedBy(repo, n, blockerId) {
      const b = db.issues.find((i) => i.id === blockerId);
      db.edges.push({ from: `${repo}#${n}`, to: `${b.repo}#${b.number}` });
    },
    getPull(repo, n) {
      const p = db.pulls.get(`${repo}#${n}`);
      if (!p) throw Object.assign(new Error(`404 pull ${repo}#${n}`), { notFound: true });
      return copy(p);
    },
    contains: (repo, base, head) => db.history.has(`${repo}:${base}:${head}`),
    getRelease: (repo, tag) => db.releases.get(`${repo}:${tag}`) ?? null,
    getLatestRelease: (repo) => db.releases.get(`${repo}:latest`) ?? null,
    findProjects: (title) => copy(db.projects.filter((p) => p.title === title)),
    createProject(title) {
      const p = { id: `P${next()}`, number: db.projects.length + 1, title, url: "https://github.com/users/RonenMars/projects/1", public: false, shortDescription: null, readme: null, fields: [field({ name: "Title", dataType: "TITLE" }), field({ name: "Repository", dataType: "REPOSITORY" })], repositories: [], views: [] };
      db.projects.push(p);
      return copy(p);
    },
    getProject: (id) => copy(project(id)),
    updateProject: (id, input) => Object.assign(project(id), input),
    linkRepo: (id, repo) => project(id).repositories.push(`RonenMars/${repo}`),
    createField: (id, f) => project(id).fields.push(field(f)),
    updateFieldOptions(fieldId, options, dataType) {
      const f = db.projects.flatMap((p) => p.fields).find((x) => x.id === fieldId);
      if (dataType !== f.dataType) throw new Error(`fake: ${f.name} is ${f.dataType}, the update sent ${dataType}`);
      f.options = options.map((o) => ({ id: o.id ?? `O-${o.name}`, ...o }));
    },
    createView(number, v) {
      const p = db.projects.find((x) => x.number === number);
      const names = (ids) => (ids ?? []).map((d) => p.fields.find((f) => f.databaseId === d).name);
      p.views.push({ id: `V${next()}`, name: v.name, layout: v.layout, filter: v.filter ?? "", columnBy: names(v.vertical_group_by), visibleFields: names(v.visible_fields) });
    },
    updateView: (id, input) => Object.assign(db.projects.flatMap((p) => p.views).find((v) => v.id === id), input),
    addItem(projectId, contentId) {
      let item = db.items.find((i) => i.projectId === projectId && i.contentId === contentId);
      if (!item) db.items.push((item = { id: `PVTI_${next()}`, projectId, contentId, values: {} }));
      return item.id;
    },
    archiveItem: (projectId, itemId) => (db.items.find((i) => i.projectId === projectId && i.id === itemId).archived = true),
    getItem(projectId, nodeId) {
      const item = db.items.find((i) => i.projectId === projectId && i.contentId === nodeId);
      return item ? { itemId: item.id, stage: item.values["QA Stage"] ?? null } : null;
    },
    setField(projectId, itemId, fieldId, value) {
      const f = project(projectId).fields.find((x) => x.id === fieldId);
      const name = (id) => f.options.find((o) => o.id === id).name;
      db.items.find((i) => i.id === itemId).values[f.name] = value.multiSelectOptionIds?.map(name) ?? (value.singleSelectOptionId ? name(value.singleSelectOptionId) : value.text);
    },
    // An item with a `type` other than ISSUE stands for a pull request or draft card.
    listItems(projectId) {
      const items = [];
      const skipped = {};
      for (const i of db.items.filter((x) => x.projectId === projectId && !x.archived)) {
        const type = i.type ?? "ISSUE";
        if (type !== "ISSUE") {
          skipped[type] = (skipped[type] ?? 0) + 1;
          continue;
        }
        const issue = db.issues.find((x) => x.nodeId === i.contentId);
        items.push({
          id: i.id, type, repo: issue.repo, number: issue.number, state: issue.state, status: i.values.Status ?? "", title: issue.title, url: issue.url, body: issue.body, author: issue.author, labels: [...issue.labels],
          stage: i.values["QA Stage"] ?? "", run: i.values["Integration Run"] ?? "", build: i.values.Build ?? "", scope: i.values["QA Scope"] ?? "",
          priority: i.values.Priority ?? "", repos: i.values.Repos ?? [], workType: i.values["Work Type"] ?? [], tags: i.values.Tags ?? [],
        });
      }
      return copy({ items, skipped });
    },
  };

  // Every call outside the read list is recorded as a write; db.fail.set(name, error) makes one call fail.
  const isRead = (name) => /^(get|list|find)/.test(name) || ["hasLabel", "contains"].includes(name);
  const target = {};
  for (const [name, fn] of Object.entries(api)) {
    target[name] =
      typeof fn !== "function"
        ? fn
        : (...args) => {
            if (db.fail.has(name)) throw db.fail.get(name);
            if (!isRead(name)) db.writes.push(name);
            return fn(...args);
          };
  }
  // A method the fake lacks still counts as a write, so code that catches the error cannot hide it.
  const gh = new Proxy(target, {
    get: (t, name) =>
      name in t || typeof name !== "string" || name === "then"
        ? t[name]
        : () => {
            db.writes.push(name);
            throw new Error(`fake GitHub has no ${name}`);
          },
  });

  // helpers for tests
  const helpers = {
    db,
    pull(repo, number, headSha, extra = {}) {
      db.pulls.set(`${repo}#${number}`, { number, state: "open", merged: false, mergeCommitSha: null, headSha, ...extra });
    },
    comment(repo, n, body, { author = "RonenMars", association = "OWNER", at = "2026-11-29T10:00:00Z" } = {}) {
      const key = `${repo}#${n}`;
      const list = db.comments.get(key) ?? [];
      list.push({ author, association, body, createdAt: at, url: `https://github.com/RonenMars/${repo}/issues/${n}#issuecomment-${next()}` });
      db.comments.set(key, list);
    },
    edit(repo, n, from, to) {
      const issue = find(repo, n);
      if (!issue.body.includes(from)) throw new Error(`fixture: body has no ${from}`);
      issue.body = issue.body.replace(from, to);
    },
    issue: (repo, n) => find(repo, n),
    stage: (nodeId) => db.items.find((i) => i.contentId === nodeId)?.values["QA Stage"],
  };
  return { gh, ...helpers };
}
