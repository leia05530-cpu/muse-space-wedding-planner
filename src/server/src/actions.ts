import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const money = z.number().int().min(0).max(100_000_000);
const shortText = z.string().trim().max(60);
const longText = z.string().trim().max(300);
const dateText = z.string().trim().max(10).regex(/^(\d{4}-\d{2}-\d{2})?$/, "日期格式应为 YYYY-MM-DD");

const settingsShape = z.object({
  partnerA: shortText,
  partnerB: shortText,
  weddingDate: dateText,
  venue: z.string().trim().max(120),
  totalBudget: money,
});

const guestShape = z.object({
  name: z.string().trim().min(1, "请填写宾客姓名").max(60),
  side: z.enum(["男方", "女方", "共同"]),
  grp: shortText,
  phone: z.string().trim().max(30),
  rsvp: z.enum(["待确认", "出席", "不出席"]),
  headcount: z.number().int().min(0).max(50),
  tableNo: shortText,
  dietary: shortText,
  gift: money,
  note: longText,
});

const vendorShape = z.object({
  category: z.enum(["场地", "婚庆策划", "摄影", "摄像", "化妆", "主持", "花艺", "婚车", "婚纱礼服", "蛋糕甜品", "乐队演出", "其他"]),
  name: z.string().trim().min(1, "请填写供应商名称").max(80),
  contact: shortText,
  phone: z.string().trim().max(30),
  quote: money,
  paid: money,
  status: z.enum(["洽谈中", "已订", "已付清"]),
  dueDate: dateText,
  note: longText,
});

const budgetShape = z.object({
  category: z.enum(["场地餐饮", "婚庆布置", "影像", "服饰造型", "珠宝首饰", "请柬喜糖", "交通住宿", "娱乐节目", "其他"]),
  name: z.string().trim().min(1, "请填写预算项目").max(80),
  planned: money,
  actual: money,
  paid: money,
  note: longText,
});

const taskShape = z.object({
  title: z.string().trim().min(1, "请填写待办事项").max(120),
  category: z.enum(["筹备", "场地", "宾客", "服饰", "影像", "仪式", "婚宴", "其他"]),
  dueDate: dateText,
  priority: z.enum(["重要", "普通", "低"]),
  done: z.boolean(),
  note: longText,
});

const okResponse = z.object({ ok: z.literal(true) });
const idResponse = z.object({ id: z.number() });

async function loadState(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [settingRows, guestRows, vendorRows, budgetRows, taskRows] = await Promise.all([
    db.select().from(schema.settings),
    db.select().from(schema.guests).orderBy(asc(schema.guests.side), asc(schema.guests.name)),
    db.select().from(schema.vendors).orderBy(asc(schema.vendors.category), asc(schema.vendors.id)),
    db.select().from(schema.budgetItems).orderBy(asc(schema.budgetItems.category), asc(schema.budgetItems.id)),
    db.select().from(schema.tasks).orderBy(asc(schema.tasks.done), asc(schema.tasks.dueDate), asc(schema.tasks.id)),
  ]);
  const s = settingRows[0];
  return {
    settings: {
      partnerA: s?.partnerA ?? "",
      partnerB: s?.partnerB ?? "",
      weddingDate: s?.weddingDate ?? "",
      venue: s?.venue ?? "",
      totalBudget: s?.totalBudget ?? 0,
    },
    guests: guestRows.map((g) => ({
      ...g,
      side: g.side as z.infer<typeof guestShape>["side"],
      rsvp: g.rsvp as z.infer<typeof guestShape>["rsvp"],
    })),
    vendors: vendorRows.map((v) => ({
      ...v,
      category: v.category as z.infer<typeof vendorShape>["category"],
      status: v.status as z.infer<typeof vendorShape>["status"],
    })),
    budgetItems: budgetRows.map((b) => ({
      ...b,
      category: b.category as z.infer<typeof budgetShape>["category"],
    })),
    tasks: taskRows.map((t) => ({
      ...t,
      done: t.done === 1,
      category: t.category as z.infer<typeof taskShape>["category"],
      priority: t.priority as z.infer<typeof taskShape>["priority"],
    })),
  };
}

const TASK_TEMPLATE: Array<z.infer<typeof taskShape>> = [
  ["确定婚期与总预算", "筹备", "重要"],
  ["预订婚宴场地", "场地", "重要"],
  ["挑选婚庆策划", "筹备", "重要"],
  ["订摄影与摄像", "影像", "重要"],
  ["订化妆师并试妆", "服饰", "重要"],
  ["订主持人", "仪式", "普通"],
  ["拍婚纱照", "影像", "普通"],
  ["选购婚纱与西装", "服饰", "重要"],
  ["买对戒", "服饰", "普通"],
  ["拟定宾客名单", "宾客", "重要"],
  ["发请柬并收集 RSVP", "宾客", "重要"],
  ["确定伴郎伴娘", "仪式", "普通"],
  ["试菜并定菜单", "婚宴", "普通"],
  ["订婚车与路线", "筹备", "普通"],
  ["订喜糖与伴手礼", "婚宴", "普通"],
  ["排座位表", "宾客", "重要"],
  ["写誓词", "仪式", "普通"],
  ["彩排并确认流程单", "仪式", "重要"],
  ["准备红包与备用金", "筹备", "普通"],
  ["确认各供应商尾款", "筹备", "重要"],
].map(([title, category, priority]) => ({
  title: title ?? "",
  category: (category ?? "筹备") as z.infer<typeof taskShape>["category"],
  priority: (priority ?? "普通") as z.infer<typeof taskShape>["priority"],
  dueDate: "",
  done: false,
  note: "",
}));

const BUDGET_TEMPLATE: Array<z.infer<typeof budgetShape>> = [
  ["场地餐饮", "婚宴酒席"],
  ["场地餐饮", "酒水饮料"],
  ["婚庆布置", "婚庆策划与布置"],
  ["婚庆布置", "花艺"],
  ["影像", "摄影"],
  ["影像", "摄像"],
  ["服饰造型", "婚纱礼服"],
  ["服饰造型", "化妆造型"],
  ["珠宝首饰", "对戒"],
  ["请柬喜糖", "请柬"],
  ["请柬喜糖", "喜糖伴手礼"],
  ["交通住宿", "婚车"],
  ["娱乐节目", "主持与演出"],
  ["其他", "备用金"],
].map(([category, name]) => ({
  category: (category ?? "其他") as z.infer<typeof budgetShape>["category"],
  name: name ?? "",
  planned: 0,
  actual: 0,
  paid: 0,
  note: "",
}));

export const Actions = {
  getState: defineAction({
    description: "读取婚礼设置、宾客、供应商、预算与待办的全部数据。",
    request: z.object({}),
    response: z.object({
      settings: settingsShape,
      guests: z.array(guestShape.extend({ id: z.number() })),
      vendors: z.array(vendorShape.extend({ id: z.number() })),
      budgetItems: z.array(budgetShape.extend({ id: z.number() })),
      tasks: z.array(taskShape.extend({ id: z.number() })),
    }),
    async handler(ctx) {
      return loadState(ctx);
    },
  }),

  updateSettings: defineAction({
    description: "保存新人姓名、婚期、场地与总预算。",
    request: settingsShape,
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.settings);
      if (existing.length === 0) {
        await db.insert(schema.settings).values({ id: 1, ...args });
      } else {
        await db.update(schema.settings).set(args).where(eq(schema.settings.id, 1));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveGuest: defineAction({
    description: "新增或更新一位宾客（含 RSVP 状态、人数、桌号与份子钱）。",
    request: guestShape.extend({ id: z.number().int().positive().optional() }),
    response: idResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) {
        await db.update(schema.guests).set(values).where(eq(schema.guests.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.guests).values(values).returning();
      if (!row) throw new Error("保存宾客失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteGuest: defineAction({
    description: "删除一位宾客。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ctx.db<typeof schema>().delete(schema.guests).where(eq(schema.guests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveVendor: defineAction({
    description: "新增或更新一家供应商（含报价、已付与状态）。",
    request: vendorShape.extend({ id: z.number().int().positive().optional() }),
    response: idResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) {
        await db.update(schema.vendors).set(values).where(eq(schema.vendors.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.vendors).values(values).returning();
      if (!row) throw new Error("保存供应商失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteVendor: defineAction({
    description: "删除一家供应商。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ctx.db<typeof schema>().delete(schema.vendors).where(eq(schema.vendors.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveBudgetItem: defineAction({
    description: "新增或更新一项预算（计划、实际、已付金额）。",
    request: budgetShape.extend({ id: z.number().int().positive().optional() }),
    response: idResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, ...values } = args;
      if (id) {
        await db.update(schema.budgetItems).set(values).where(eq(schema.budgetItems.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.budgetItems).values(values).returning();
      if (!row) throw new Error("保存预算失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteBudgetItem: defineAction({
    description: "删除一项预算。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ctx.db<typeof schema>().delete(schema.budgetItems).where(eq(schema.budgetItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveTask: defineAction({
    description: "新增或更新一项筹备待办。",
    request: taskShape.extend({ id: z.number().int().positive().optional() }),
    response: idResponse,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const { id, done, ...rest } = args;
      const values = { ...rest, done: done ? 1 : 0 };
      if (id) {
        await db.update(schema.tasks).set(values).where(eq(schema.tasks.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.tasks).values(values).returning();
      if (!row) throw new Error("保存待办失败，请重试");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteTask: defineAction({
    description: "删除一项待办。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ctx.db<typeof schema>().delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  importTaskTemplate: defineAction({
    description: "导入通用婚礼筹备待办清单模板（跳过已存在的同名事项）。",
    request: z.object({}),
    response: z.object({ added: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.tasks);
      const titles = new Set(existing.map((t) => t.title));
      const fresh = TASK_TEMPLATE.filter((t) => !titles.has(t.title));
      if (fresh.length > 0) {
        await db.insert(schema.tasks).values(fresh.map(({ done, ...rest }) => ({ ...rest, done: done ? 1 : 0 })));
      }
      ctx.invalidateQueries();
      return { added: fresh.length };
    },
  }),

  importBudgetTemplate: defineAction({
    description: "导入通用婚礼预算分类模板（跳过已存在的同名项目，金额留空待填）。",
    request: z.object({}),
    response: z.object({ added: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.budgetItems);
      const names = new Set(existing.map((b) => b.name));
      const fresh = BUDGET_TEMPLATE.filter((b) => !names.has(b.name));
      if (fresh.length > 0) {
        await db.insert(schema.budgetItems).values(fresh);
      }
      ctx.invalidateQueries();
      return { added: fresh.length };
    },
  }),
} satisfies ActionsModule;
