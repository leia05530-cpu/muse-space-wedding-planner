import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
import heroImg from "./assets/hero.webp";

type State = ApiResponse<typeof api, "getState">;
type Guest = State["guests"][number];
type Vendor = State["vendors"][number];
type BudgetItem = State["budgetItems"][number];
type Task = State["tasks"][number];
type Tab = "overview" | "guests" | "vendors" | "budget" | "tasks";

const GUEST_SIDES = ["男方", "女方", "共同"] as const;
const RSVPS = ["待确认", "出席", "不出席"] as const;
const VENDOR_CATS = ["场地", "婚庆策划", "摄影", "摄像", "化妆", "主持", "花艺", "婚车", "婚纱礼服", "蛋糕甜品", "乐队演出", "其他"] as const;
const VENDOR_STATUS = ["洽谈中", "已订", "已付清"] as const;
const BUDGET_CATS = ["场地餐饮", "婚庆布置", "影像", "服饰造型", "珠宝首饰", "请柬喜糖", "交通住宿", "娱乐节目", "其他"] as const;
const TASK_CATS = ["筹备", "场地", "宾客", "服饰", "影像", "仪式", "婚宴", "其他"] as const;
const PRIORITIES = ["重要", "普通", "低"] as const;

function money(n: number): string {
  return `¥${n.toLocaleString("zh-CN")}`;
}

function daysUntil(dateStr: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const week = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][d.getDay()] ?? "";
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${week}`;
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["state"] });
}

/* ---------- shared bits ---------- */

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 sm:items-center" role="dialog" aria-label={title}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pb-safe pt-4 sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-serif-cn text-lg font-bold text-[var(--text)]">{title}</h2>
          <button type="button" aria-label="关闭" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg)] text-[var(--dim)]">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-[var(--dim)]">{label}</span>
      {children}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";

function Chips<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          aria-pressed={value === opt}
          onClick={() => onChange(opt)}
          className={`min-h-9 rounded-full px-3.5 text-sm ${
            value === opt
              ? "bg-[var(--accent)] font-medium text-[var(--on-accent)]"
              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
          }`}
        >
          {opt}
        </button>
      ))}
    </div>
  );
}

function FormFooter({ error, saving, onSave, saveLabel }: { error: string; saving: boolean; onSave: () => void; saveLabel: string }) {
  return (
    <div className="mt-5 pb-4">
      {error && (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className="w-full rounded-full bg-[var(--accent)] py-3 text-base font-medium text-[var(--on-accent)] disabled:opacity-50"
      >
        {saving ? "保存中…" : saveLabel}
      </button>
    </div>
  );
}

function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <button type="button" aria-label={label} onClick={() => setConfirming(true)} className="min-h-9 rounded-full px-3 text-sm text-[var(--dim)]">
        删除
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button type="button" aria-label={`确认${label}`} onClick={onDelete} className="min-h-9 rounded-full bg-red-600 px-3 text-sm font-medium text-white">
        确认删除
      </button>
      <button type="button" aria-label="取消删除" onClick={() => setConfirming(false)} className="min-h-9 rounded-full px-2 text-sm text-[var(--dim)]">
        取消
      </button>
    </span>
  );
}

function Progress({ value, total, color = "var(--accent)" }: { value: number; total: number; color?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-[var(--border)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-10 text-center">
      <p className="text-sm leading-relaxed text-[var(--dim)]">{text}</p>
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]">
      ＋ {label}
    </button>
  );
}

function GhostButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-full border border-[var(--gold)] px-4 py-2 text-sm font-medium text-[var(--text)] disabled:opacity-50"
    >
      {label}
    </button>
  );
}

function num(v: string): number {
  const n = Number.parseInt(v.replace(/[^\d]/g, ""), 10);
  return Number.isNaN(n) ? 0 : n;
}

/* ---------- forms ---------- */

function SettingsForm({ initial, onClose }: { initial: State["settings"]; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [partnerA, setPartnerA] = useState(initial.partnerA);
  const [partnerB, setPartnerB] = useState(initial.partnerB);
  const [weddingDate, setWeddingDate] = useState(initial.weddingDate);
  const [venue, setVenue] = useState(initial.venue);
  const [totalBudget, setTotalBudget] = useState(initial.totalBudget ? String(initial.totalBudget) : "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.updateSettings({ partnerA: partnerA.trim(), partnerB: partnerB.trim(), weddingDate, venue: venue.trim(), totalBudget: num(totalBudget) }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="新郎 / 一方姓名">
          <input {...FIELDS.updateSettings.partnerA} aria-label="新郎或一方姓名" className={inputCls} value={partnerA} onChange={(e) => setPartnerA(e.target.value)} placeholder="如：张小明" />
        </Field>
        <Field label="新娘 / 另一方姓名">
          <input {...FIELDS.updateSettings.partnerB} aria-label="新娘或另一方姓名" className={inputCls} value={partnerB} onChange={(e) => setPartnerB(e.target.value)} placeholder="如：李小红" />
        </Field>
      </div>
      <Field label="婚礼日期">
        <input {...FIELDS.updateSettings.weddingDate} aria-label="婚礼日期" type="date" className={inputCls} value={weddingDate} onChange={(e) => setWeddingDate(e.target.value)} />
      </Field>
      <Field label="婚礼场地">
        <input {...FIELDS.updateSettings.venue} aria-label="婚礼场地" className={inputCls} value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="酒店 / 草坪 / 城市" />
      </Field>
      <Field label="总预算（元）">
        <input {...FIELDS.updateSettings.totalBudget} aria-label="总预算（元）" inputMode="numeric" className={inputCls} value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} placeholder="如：200000" />
      </Field>
      <FormFooter error={error} saving={save.isPending} onSave={() => save.mutate()} saveLabel="保存婚礼信息" />
    </div>
  );
}

function GuestForm({ initial, onClose }: { initial: Guest | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [name, setName] = useState(initial?.name ?? "");
  const [side, setSide] = useState<Guest["side"]>(initial?.side ?? "共同");
  const [grp, setGrp] = useState(initial?.grp ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [rsvp, setRsvp] = useState<Guest["rsvp"]>(initial?.rsvp ?? "待确认");
  const [headcount, setHeadcount] = useState(String(initial?.headcount ?? 1));
  const [tableNo, setTableNo] = useState(initial?.tableNo ?? "");
  const [dietary, setDietary] = useState(initial?.dietary ?? "");
  const [gift, setGift] = useState(initial?.gift ? String(initial.gift) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveGuest({
        id: initial?.id,
        name: name.trim(),
        side,
        grp: grp.trim(),
        phone: phone.trim(),
        rsvp,
        headcount: num(headcount),
        tableNo: tableNo.trim(),
        dietary: dietary.trim(),
        gift: num(gift),
        note: note.trim(),
      }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  const submit = () => {
    if (!name.trim()) {
      setError("请填写宾客姓名");
      return;
    }
    save.mutate();
  };
  return (
    <div className="grid gap-4">
      <Field label="姓名 *">
        <input {...FIELDS.saveGuest.name} aria-label="宾客姓名" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="宾客姓名" />
      </Field>
      <Field label="归属">
        <Chips label="宾客归属" options={GUEST_SIDES} value={side} onChange={setSide} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="分组">
          <input {...FIELDS.saveGuest.grp} aria-label="宾客分组" className={inputCls} value={grp} onChange={(e) => setGrp(e.target.value)} placeholder="家人 / 同事 / 同学" />
        </Field>
        <Field label="电话">
          <input {...FIELDS.saveGuest.phone} aria-label="宾客电话" inputMode="tel" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="手机号" />
        </Field>
      </div>
      <Field label="RSVP 状态">
        <Chips label="RSVP 状态" options={RSVPS} value={rsvp} onChange={setRsvp} />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="出席人数">
          <input {...FIELDS.saveGuest.headcount} aria-label="出席人数" inputMode="numeric" className={inputCls} value={headcount} onChange={(e) => setHeadcount(e.target.value)} />
        </Field>
        <Field label="桌号">
          <input {...FIELDS.saveGuest.tableNo} aria-label="桌号" className={inputCls} value={tableNo} onChange={(e) => setTableNo(e.target.value)} placeholder="如：8桌" />
        </Field>
        <Field label="份子钱（元）">
          <input {...FIELDS.saveGuest.gift} aria-label="份子钱（元）" inputMode="numeric" className={inputCls} value={gift} onChange={(e) => setGift(e.target.value)} placeholder="0" />
        </Field>
      </div>
      <Field label="饮食忌口">
        <input {...FIELDS.saveGuest.dietary} aria-label="饮食忌口" className={inputCls} value={dietary} onChange={(e) => setDietary(e.target.value)} placeholder="素食 / 不吃辣 / 过敏…" />
      </Field>
      <Field label="备注">
        <input {...FIELDS.saveGuest.note} aria-label="宾客备注" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="带孩子、需接送…" />
      </Field>
      <FormFooter error={error} saving={save.isPending} onSave={submit} saveLabel={initial ? "保存修改" : "添加宾客"} />
    </div>
  );
}

function VendorForm({ initial, onClose }: { initial: Vendor | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [category, setCategory] = useState<Vendor["category"]>(initial?.category ?? "场地");
  const [name, setName] = useState(initial?.name ?? "");
  const [contact, setContact] = useState(initial?.contact ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [quote, setQuote] = useState(initial?.quote ? String(initial.quote) : "");
  const [paid, setPaid] = useState(initial?.paid ? String(initial.paid) : "");
  const [status, setStatus] = useState<Vendor["status"]>(initial?.status ?? "洽谈中");
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveVendor({
        id: initial?.id,
        category,
        name: name.trim(),
        contact: contact.trim(),
        phone: phone.trim(),
        quote: num(quote),
        paid: num(paid),
        status,
        dueDate,
        note: note.trim(),
      }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  const submit = () => {
    if (!name.trim()) {
      setError("请填写供应商名称");
      return;
    }
    save.mutate();
  };
  return (
    <div className="grid gap-4">
      <Field label="类别">
        <select aria-label="供应商类别" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as Vendor["category"])}>
          {VENDOR_CATS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="名称 *">
        <input {...FIELDS.saveVendor.name} aria-label="供应商名称" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="如：XX 酒店 / XX 摄影工作室" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="联系人">
          <input {...FIELDS.saveVendor.contact} aria-label="联系人" className={inputCls} value={contact} onChange={(e) => setContact(e.target.value)} />
        </Field>
        <Field label="电话">
          <input {...FIELDS.saveVendor.phone} aria-label="供应商电话" inputMode="tel" className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="报价（元）">
          <input {...FIELDS.saveVendor.quote} aria-label="报价（元）" inputMode="numeric" className={inputCls} value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="0" />
        </Field>
        <Field label="已付（元）">
          <input {...FIELDS.saveVendor.paid} aria-label="已付金额（元）" inputMode="numeric" className={inputCls} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="定金+已付" />
        </Field>
      </div>
      <Field label="状态">
        <Chips label="供应商状态" options={VENDOR_STATUS} value={status} onChange={setStatus} />
      </Field>
      <Field label="尾款 / 交付日期">
        <input {...FIELDS.saveVendor.dueDate} aria-label="尾款或交付日期" type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </Field>
      <Field label="备注">
        <input {...FIELDS.saveVendor.note} aria-label="供应商备注" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="套餐内容、合同要点…" />
      </Field>
      <FormFooter error={error} saving={save.isPending} onSave={submit} saveLabel={initial ? "保存修改" : "添加供应商"} />
    </div>
  );
}

function BudgetForm({ initial, onClose }: { initial: BudgetItem | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [category, setCategory] = useState<BudgetItem["category"]>(initial?.category ?? "场地餐饮");
  const [name, setName] = useState(initial?.name ?? "");
  const [planned, setPlanned] = useState(initial?.planned ? String(initial.planned) : "");
  const [actual, setActual] = useState(initial?.actual ? String(initial.actual) : "");
  const [paid, setPaid] = useState(initial?.paid ? String(initial.paid) : "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveBudgetItem({
        id: initial?.id,
        category,
        name: name.trim(),
        planned: num(planned),
        actual: num(actual),
        paid: num(paid),
        note: note.trim(),
      }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  const submit = () => {
    if (!name.trim()) {
      setError("请填写预算项目");
      return;
    }
    save.mutate();
  };
  return (
    <div className="grid gap-4">
      <Field label="分类">
        <select aria-label="预算分类" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as BudgetItem["category"])}>
          {BUDGET_CATS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>
      <Field label="项目 *">
        <input {...FIELDS.saveBudgetItem.name} aria-label="预算项目" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="如：婚宴酒席（30桌）" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="计划（元）">
          <input {...FIELDS.saveBudgetItem.planned} aria-label="计划金额（元）" inputMode="numeric" className={inputCls} value={planned} onChange={(e) => setPlanned(e.target.value)} placeholder="0" />
        </Field>
        <Field label="实际（元）">
          <input {...FIELDS.saveBudgetItem.actual} aria-label="实际金额（元）" inputMode="numeric" className={inputCls} value={actual} onChange={(e) => setActual(e.target.value)} placeholder="0" />
        </Field>
        <Field label="已付（元）">
          <input {...FIELDS.saveBudgetItem.paid} aria-label="已付金额（元）" inputMode="numeric" className={inputCls} value={paid} onChange={(e) => setPaid(e.target.value)} placeholder="0" />
        </Field>
      </div>
      <Field label="备注">
        <input {...FIELDS.saveBudgetItem.note} aria-label="预算备注" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending} onSave={submit} saveLabel={initial ? "保存修改" : "添加预算项"} />
    </div>
  );
}

function TaskForm({ initial, onClose }: { initial: Task | null; onClose: () => void }) {
  const invalidate = useInvalidate();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState<Task["category"]>(initial?.category ?? "筹备");
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? "");
  const [priority, setPriority] = useState<Task["priority"]>(initial?.priority ?? "普通");
  const [note, setNote] = useState(initial?.note ?? "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveTask({ id: initial?.id, title: title.trim(), category, dueDate, priority, done: initial?.done ?? false, note: note.trim() }),
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (e) => setError(e.message),
  });
  const submit = () => {
    if (!title.trim()) {
      setError("请填写待办事项");
      return;
    }
    save.mutate();
  };
  return (
    <div className="grid gap-4">
      <Field label="事项 *">
        <input {...FIELDS.saveTask.title} aria-label="待办事项" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="如：确认婚车路线" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="分类">
          <select aria-label="待办分类" className={inputCls} value={category} onChange={(e) => setCategory(e.target.value as Task["category"])}>
            {TASK_CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Field>
        <Field label="截止日期">
          <input {...FIELDS.saveTask.dueDate} aria-label="截止日期" type="date" className={inputCls} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
      <Field label="优先级">
        <Chips label="优先级" options={PRIORITIES} value={priority} onChange={setPriority} />
      </Field>
      <Field label="备注">
        <input {...FIELDS.saveTask.note} aria-label="待办备注" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <FormFooter error={error} saving={save.isPending} onSave={submit} saveLabel={initial ? "保存修改" : "添加待办"} />
    </div>
  );
}

/* ---------- sections ---------- */

function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div>
        <h2 className="font-serif-cn text-2xl font-bold text-[var(--text)]">{title}</h2>
        {sub && <p className="mt-1 text-sm text-[var(--dim)]">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function Overview({ data, go }: { data: State; go: (t: Tab) => void }) {
  const [editing, setEditing] = useState(false);
  const s = data.settings;
  const days = daysUntil(s.weddingDate);
  const attending = data.guests.filter((g) => g.rsvp === "出席");
  const attendingHeads = attending.reduce((sum, g) => sum + g.headcount, 0);
  const pending = data.guests.filter((g) => g.rsvp === "待确认").length;
  const budgetPaid = data.budgetItems.reduce((sum, b) => sum + b.paid, 0);
  const budgetActual = data.budgetItems.reduce((sum, b) => sum + b.actual, 0);
  const bookedVendors = data.vendors.filter((v) => v.status !== "洽谈中").length;
  const doneTasks = data.tasks.filter((t) => t.done).length;
  const upcoming = data.tasks.filter((t) => !t.done).slice(0, 5);
  const vendorBalance = data.vendors.filter((v) => v.quote > v.paid);
  const names = [s.partnerA, s.partnerB].filter(Boolean).join("  &  ");

  const stats: Array<{ label: string; value: string; detail: string; tab: Tab }> = [
    { label: "确认出席", value: `${attendingHeads} 人`, detail: pending > 0 ? `还有 ${pending} 位待确认` : "宾客已全部回复", tab: "guests" },
    {
      label: "预算已付",
      value: money(budgetPaid),
      detail: s.totalBudget > 0 ? `总预算 ${money(s.totalBudget)}` : `实际花费 ${money(budgetActual)}`,
      tab: "budget",
    },
    { label: "供应商已订", value: `${bookedVendors} / ${data.vendors.length}`, detail: vendorBalance.length > 0 ? `${vendorBalance.length} 家还有尾款` : "尾款已结清", tab: "vendors" },
    { label: "筹备进度", value: data.tasks.length ? `${doneTasks} / ${data.tasks.length}` : "未开始", detail: data.tasks.length ? `还剩 ${data.tasks.length - doneTasks} 项待办` : "导入清单开始筹备", tab: "tasks" },
  ];

  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl border border-[var(--border)]">
        <img src={heroImg} alt="水彩婚礼花拱与对戒插画" className="h-[430px] w-full object-cover object-top sm:h-[480px]" />
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-6 pb-7 pt-16 text-center" style={{ background: "linear-gradient(to top, rgba(250,246,240,0.96) 55%, rgba(250,246,240,0))" }}>
          {names ? (
            <p className="font-serif-cn text-2xl font-bold tracking-wide text-[#7a2233]">{names}</p>
          ) : (
            <p className="font-serif-cn text-2xl font-bold tracking-wide text-[#7a2233]">我们的婚礼</p>
          )}
          {days !== null ? (
            <>
              <p className="mt-2 text-sm text-[#8a7f76]">{days > 0 ? "距离婚礼还有" : days === 0 ? "就是今天" : "婚礼已举行"}</p>
              {days > 0 && (
                <p className="font-serif-cn text-6xl font-black leading-none text-[#7a2233]">
                  {days}
                  <span className="ml-1 text-xl font-bold">天</span>
                </p>
              )}
              <p className="mt-2 text-sm text-[#5c4f47]">
                {formatDate(s.weddingDate)}
                {s.venue ? ` · ${s.venue}` : ""}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-[#5c4f47]">填上婚期，这里会开始倒计时</p>
          )}
          <button type="button" onClick={() => setEditing(true)} className="mt-4 rounded-full bg-[#7a2233] px-5 py-2 text-sm font-medium text-[#fff8f2]">
            {s.weddingDate || names ? "编辑婚礼信息" : "填写婚礼信息"}
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        {stats.map((stat) => (
          <button
            key={stat.label}
            type="button"
            aria-label={`${stat.label}：${stat.value}，${stat.detail}`}
            onClick={() => go(stat.tab)}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left"
          >
            <p className="text-sm text-[var(--dim)]">{stat.label}</p>
            <p className="font-serif-cn mt-1 text-2xl font-bold text-[var(--text)]">{stat.value}</p>
            <p className="mt-1 text-xs text-[var(--dim)]">{stat.detail}</p>
          </button>
        ))}
      </div>

      {s.totalBudget > 0 && (
        <div className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <p className="text-sm font-medium text-[var(--text)]">预算使用</p>
            <p className="text-sm text-[var(--dim)]">
              实际 {money(budgetActual)} / {money(s.totalBudget)}
            </p>
          </div>
          <Progress value={budgetActual} total={s.totalBudget} color={budgetActual > s.totalBudget ? "#c0392b" : "var(--gold)"} />
          {budgetActual > s.totalBudget && <p className="mt-2 text-sm text-red-600 dark:text-red-400">已超出总预算 {money(budgetActual - s.totalBudget)}</p>}
        </div>
      )}

      <h3 className="font-serif-cn mb-3 mt-7 text-lg font-bold text-[var(--text)]">接下来要做的事</h3>
      {upcoming.length === 0 ? (
        <Empty
          text={data.tasks.length === 0 ? "还没有待办。去待办页一键导入筹备清单，从订场地开始一项项打勾。" : "待办全部完成，可以安心等婚礼了。"}
          action={<GhostButton label="去待办清单" onClick={() => go("tasks")} />}
        />
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4">
          {upcoming.map((t) => {
            const d = daysUntil(t.dueDate);
            return (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-base text-[var(--text)]">
                    {t.priority === "重要" && <span className="mr-1.5 text-[var(--accent)]">●</span>}
                    {t.title}
                  </p>
                  <p className="text-xs text-[var(--dim)]">{t.category}</p>
                </div>
                {t.dueDate && (
                  <span className={`shrink-0 text-sm ${d !== null && d < 0 ? "font-medium text-red-600 dark:text-red-400" : "text-[var(--dim)]"}`}>
                    {d !== null && d < 0 ? `逾期 ${-d} 天` : d === 0 ? "今天截止" : `${t.dueDate.slice(5)} 截止`}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <Sheet title="婚礼信息" onClose={() => setEditing(false)}>
          <SettingsForm initial={s} onClose={() => setEditing(false)} />
        </Sheet>
      )}
    </div>
  );
}

function Guests({ data }: { data: State }) {
  const invalidate = useInvalidate();
  const [filter, setFilter] = useState<"全部" | Guest["rsvp"]>("全部");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Guest | null | "new">(null);
  const cycle = useMutation({
    mutationFn: (g: Guest) => {
      const next = RSVPS[(RSVPS.indexOf(g.rsvp) + 1) % RSVPS.length] ?? "待确认";
      const { id, ...rest } = g;
      return api.saveGuest({ id, ...rest, rsvp: next });
    },
    onSuccess: invalidate,
    onError: () => {},
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteGuest({ id }), onSuccess: invalidate, onError: () => {} });

  const heads = (list: Guest[]) => list.reduce((sum, g) => sum + g.headcount, 0);
  const attending = data.guests.filter((g) => g.rsvp === "出席");
  const giftTotal = data.guests.reduce((sum, g) => sum + g.gift, 0);
  const visible = data.guests.filter(
    (g) => (filter === "全部" || g.rsvp === filter) && (search.trim() === "" || g.name.includes(search.trim()) || g.grp.includes(search.trim())),
  );
  const rsvpStyle: Record<Guest["rsvp"], string> = {
    出席: "bg-[var(--sage)] text-white",
    待确认: "bg-[var(--gold)] text-white",
    不出席: "bg-[var(--border)] text-[var(--dim)]",
  };

  return (
    <div>
      <SectionHead
        title="宾客与 RSVP"
        sub={`共 ${data.guests.length} 位邀请 · 确认出席 ${heads(attending)} 人（约 ${Math.ceil(heads(attending) / 10)} 桌）${giftTotal > 0 ? ` · 已收份子钱 ${money(giftTotal)}` : ""}`}
        action={<AddButton label="添加宾客" onClick={() => setEditing("new")} />}
      />
      <div className="mb-4 grid gap-3">
        <Chips label="按 RSVP 筛选" options={["全部", ...RSVPS] as const} value={filter} onChange={setFilter} />
        <input aria-label="搜索宾客" className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索姓名或分组" />
      </div>
      {data.guests.length === 0 ? (
        <Empty text="宾客名单还是空的。把要邀请的人一位位加进来，回复出席后点状态标签就能更新，人数和桌数会自动统计。" action={<AddButton label="添加第一位宾客" onClick={() => setEditing("new")} />} />
      ) : visible.length === 0 ? (
        <Empty text="这个筛选下没有宾客。" />
      ) : (
        <ul className="grid gap-3">
          {visible.map((g) => (
            <li key={g.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-serif-cn text-lg font-bold text-[var(--text)]">
                    {g.name}
                    {g.headcount > 1 && <span className="ml-2 text-sm font-medium text-[var(--dim)]">×{g.headcount} 人</span>}
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--dim)]">
                    {[g.side, g.grp, g.tableNo, g.dietary].filter(Boolean).join(" · ")}
                  </p>
                  {(g.phone || g.gift > 0 || g.note) && (
                    <p className="mt-0.5 text-sm text-[var(--dim)]">
                      {g.phone && (
                        <a href={`tel:${g.phone}`} className="text-[var(--accent)] underline-offset-2">
                          {g.phone}
                        </a>
                      )}
                      {g.gift > 0 && <span>{g.phone ? " · " : ""}份子钱 {money(g.gift)}</span>}
                      {g.note && <span> · {g.note}</span>}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`${g.name} 当前${g.rsvp}，点按切换状态`}
                  onClick={() => cycle.mutate(g)}
                  className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium ${rsvpStyle[g.rsvp]}`}
                >
                  {g.rsvp}
                </button>
              </div>
              <div className="mt-2 flex justify-end gap-1 border-t border-[var(--border)] pt-2">
                <button type="button" aria-label={`编辑宾客 ${g.name}`} onClick={() => setEditing(g)} className="min-h-9 rounded-full px-3 text-sm text-[var(--accent)]">
                  编辑
                </button>
                <DeleteButton label={`删除宾客 ${g.name}`} onDelete={() => remove.mutate(g.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing !== null && (
        <Sheet title={editing === "new" ? "添加宾客" : "编辑宾客"} onClose={() => setEditing(null)}>
          <GuestForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}

function Vendors({ data }: { data: State }) {
  const invalidate = useInvalidate();
  const [filter, setFilter] = useState<"全部" | Vendor["status"]>("全部");
  const [editing, setEditing] = useState<Vendor | null | "new">(null);
  const cycle = useMutation({
    mutationFn: (v: Vendor) => {
      const next = VENDOR_STATUS[(VENDOR_STATUS.indexOf(v.status) + 1) % VENDOR_STATUS.length] ?? "洽谈中";
      const { id, ...rest } = v;
      return api.saveVendor({ id, ...rest, status: next });
    },
    onSuccess: invalidate,
    onError: () => {},
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteVendor({ id }), onSuccess: invalidate, onError: () => {} });

  const totalQuote = data.vendors.reduce((sum, v) => sum + v.quote, 0);
  const totalPaid = data.vendors.reduce((sum, v) => sum + v.paid, 0);
  const visible = data.vendors.filter((v) => filter === "全部" || v.status === filter);
  const statusStyle: Record<Vendor["status"], string> = {
    已付清: "bg-[var(--sage)] text-white",
    已订: "bg-[var(--accent)] text-[var(--on-accent)]",
    洽谈中: "bg-[var(--gold)] text-white",
  };

  return (
    <div>
      <SectionHead
        title="供应商"
        sub={data.vendors.length ? `报价合计 ${money(totalQuote)} · 已付 ${money(totalPaid)} · 待付尾款 ${money(Math.max(0, totalQuote - totalPaid))}` : "场地、摄影、化妆……订一家记一家"}
        action={<AddButton label="添加供应商" onClick={() => setEditing("new")} />}
      />
      <div className="mb-4">
        <Chips label="按状态筛选" options={["全部", ...VENDOR_STATUS] as const} value={filter} onChange={setFilter} />
      </div>
      {data.vendors.length === 0 ? (
        <Empty text="还没有供应商记录。谈好的场地、摄影、化妆师都记在这里，报价、定金和尾款日期一目了然。" action={<AddButton label="添加第一家" onClick={() => setEditing("new")} />} />
      ) : visible.length === 0 ? (
        <Empty text="这个状态下没有供应商。" />
      ) : (
        <ul className="grid gap-3">
          {visible.map((v) => {
            const balance = v.quote - v.paid;
            const d = daysUntil(v.dueDate);
            return (
              <li key={v.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-wide text-[var(--gold)]">{v.category}</p>
                    <p className="font-serif-cn mt-0.5 text-lg font-bold text-[var(--text)]">{v.name}</p>
                    {(v.contact || v.phone) && (
                      <p className="mt-0.5 text-sm text-[var(--dim)]">
                        {v.contact}
                        {v.phone && (
                          <>
                            {v.contact ? " · " : ""}
                            <a href={`tel:${v.phone}`} className="text-[var(--accent)]">
                              {v.phone}
                            </a>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`${v.name} 当前${v.status}，点按切换状态`}
                    onClick={() => cycle.mutate(v)}
                    className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-medium ${statusStyle[v.status]}`}
                  >
                    {v.status}
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-[var(--bg)] py-2">
                    <p className="text-xs text-[var(--dim)]">报价</p>
                    <p className="font-medium text-[var(--text)]">{money(v.quote)}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg)] py-2">
                    <p className="text-xs text-[var(--dim)]">已付</p>
                    <p className="font-medium text-[var(--text)]">{money(v.paid)}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg)] py-2">
                    <p className="text-xs text-[var(--dim)]">尾款</p>
                    <p className={`font-medium ${balance > 0 ? "text-[var(--accent)]" : "text-[var(--sage)]"}`}>{balance > 0 ? money(balance) : "已结清"}</p>
                  </div>
                </div>
                {(v.dueDate || v.note) && (
                  <p className="mt-2 text-sm text-[var(--dim)]">
                    {v.dueDate && (
                      <span className={d !== null && d < 0 && balance > 0 ? "font-medium text-red-600 dark:text-red-400" : ""}>
                        {v.dueDate} 前付尾款{d !== null && balance > 0 ? (d < 0 ? `（已逾期 ${-d} 天）` : d === 0 ? "（今天）" : `（还有 ${d} 天）`) : ""}
                      </span>
                    )}
                    {v.note && <span>{v.dueDate ? " · " : ""}{v.note}</span>}
                  </p>
                )}
                <div className="mt-2 flex justify-end gap-1 border-t border-[var(--border)] pt-2">
                  <button type="button" aria-label={`编辑供应商 ${v.name}`} onClick={() => setEditing(v)} className="min-h-9 rounded-full px-3 text-sm text-[var(--accent)]">
                    编辑
                  </button>
                  <DeleteButton label={`删除供应商 ${v.name}`} onDelete={() => remove.mutate(v.id)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing !== null && (
        <Sheet title={editing === "new" ? "添加供应商" : "编辑供应商"} onClose={() => setEditing(null)}>
          <VendorForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}

function Budget({ data }: { data: State }) {
  const invalidate = useInvalidate();
  const [editing, setEditing] = useState<BudgetItem | null | "new">(null);
  const [notice, setNotice] = useState("");
  const remove = useMutation({ mutationFn: (id: number) => api.deleteBudgetItem({ id }), onSuccess: invalidate, onError: () => {} });
  const importTemplate = useMutation({
    mutationFn: () => api.importBudgetTemplate({}),
    onSuccess: (r) => {
      invalidate();
      setNotice(r.added > 0 ? `已导入 ${r.added} 个预算项目，填上金额即可。` : "模板项目都已经在清单里了。");
    },
    onError: (e) => setNotice(e.message),
  });

  const planned = data.budgetItems.reduce((sum, b) => sum + b.planned, 0);
  const actual = data.budgetItems.reduce((sum, b) => sum + b.actual, 0);
  const paid = data.budgetItems.reduce((sum, b) => sum + b.paid, 0);
  const byCategory = useMemo(() => {
    const map = new Map<string, { planned: number; actual: number }>();
    for (const b of data.budgetItems) {
      const cur = map.get(b.category) ?? { planned: 0, actual: 0 };
      cur.planned += b.planned;
      cur.actual += b.actual;
      map.set(b.category, cur);
    }
    return [...map.entries()];
  }, [data.budgetItems]);

  return (
    <div>
      <SectionHead title="预算" sub="计划、实际、已付三本账，超支一眼可见" action={<AddButton label="添加预算项" onClick={() => setEditing("new")} />} />
      {notice && (
        <p role="status" className="mb-3 text-sm text-[var(--dim)]">
          {notice}
        </p>
      )}
      {data.budgetItems.length === 0 ? (
        <Empty
          text="预算表还是空的。一键导入通用分类模板（酒席、布置、影像、服饰…），再逐项填金额；也可以自己添加。"
          action={
            <>
              <GhostButton label={importTemplate.isPending ? "导入中…" : "导入预算模板"} disabled={importTemplate.isPending} onClick={() => importTemplate.mutate()} />
              <AddButton label="自己添加" onClick={() => setEditing("new")} />
            </>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              { label: "计划总计", value: planned },
              { label: "实际总计", value: actual },
              { label: "已付总计", value: paid },
            ].map((x) => (
              <div key={x.label} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-center">
                <p className="text-xs text-[var(--dim)]">{x.label}</p>
                <p className="font-serif-cn mt-1 text-lg font-bold text-[var(--text)]">{money(x.value)}</p>
              </div>
            ))}
          </div>
          {data.settings.totalBudget > 0 && (
            <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="mb-2 flex items-baseline justify-between text-sm">
                <span className="font-medium text-[var(--text)]">占总预算 {money(data.settings.totalBudget)}</span>
                <span className={actual > data.settings.totalBudget ? "font-medium text-red-600 dark:text-red-400" : "text-[var(--dim)]"}>
                  {actual > data.settings.totalBudget ? `超支 ${money(actual - data.settings.totalBudget)}` : `还剩 ${money(data.settings.totalBudget - actual)}`}
                </span>
              </div>
              <Progress value={actual} total={data.settings.totalBudget} color={actual > data.settings.totalBudget ? "#c0392b" : "var(--gold)"} />
            </div>
          )}

          <h3 className="font-serif-cn mb-2 mt-6 text-base font-bold text-[var(--text)]">分类小计</h3>
          <ul className="grid gap-2">
            {byCategory.map(([cat, sums]) => (
              <li key={cat} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium text-[var(--text)]">{cat}</span>
                  <span className="text-[var(--dim)]">
                    实际 {money(sums.actual)}
                    {sums.planned > 0 ? ` / 计划 ${money(sums.planned)}` : ""}
                  </span>
                </div>
                <Progress value={sums.actual} total={Math.max(sums.planned, sums.actual)} color={sums.planned > 0 && sums.actual > sums.planned ? "#c0392b" : "var(--sage)"} />
              </li>
            ))}
          </ul>

          <h3 className="font-serif-cn mb-2 mt-6 text-base font-bold text-[var(--text)]">明细</h3>
          <ul className="grid gap-3">
            {data.budgetItems.map((b) => (
              <li key={b.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium tracking-wide text-[var(--gold)]">{b.category}</p>
                    <p className="font-serif-cn mt-0.5 text-lg font-bold text-[var(--text)]">{b.name}</p>
                    {b.note && <p className="mt-0.5 text-sm text-[var(--dim)]">{b.note}</p>}
                  </div>
                  {b.planned > 0 && b.actual > b.planned && (
                    <span className="shrink-0 rounded-full bg-red-100 px-2.5 py-1 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                      超计划 {money(b.actual - b.planned)}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-[var(--dim)]">
                  计划 {money(b.planned)} · 实际 {money(b.actual)} · 已付 {money(b.paid)}
                  {b.actual > b.paid ? ` · 待付 ${money(b.actual - b.paid)}` : ""}
                </p>
                <div className="mt-2 flex justify-end gap-1 border-t border-[var(--border)] pt-2">
                  <button type="button" aria-label={`编辑预算 ${b.name}`} onClick={() => setEditing(b)} className="min-h-9 rounded-full px-3 text-sm text-[var(--accent)]">
                    编辑
                  </button>
                  <DeleteButton label={`删除预算 ${b.name}`} onDelete={() => remove.mutate(b.id)} />
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 text-center">
            <GhostButton label={importTemplate.isPending ? "导入中…" : "补齐预算模板分类"} disabled={importTemplate.isPending} onClick={() => importTemplate.mutate()} />
          </div>
        </>
      )}
      {editing !== null && (
        <Sheet title={editing === "new" ? "添加预算项" : "编辑预算项"} onClose={() => setEditing(null)}>
          <BudgetForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}

function Tasks({ data }: { data: State }) {
  const invalidate = useInvalidate();
  const [filter, setFilter] = useState<"全部" | "未完成" | "已完成">("全部");
  const [editing, setEditing] = useState<Task | null | "new">(null);
  const [notice, setNotice] = useState("");
  const toggle = useMutation({
    mutationFn: (t: Task) => {
      const { id, ...rest } = t;
      return api.saveTask({ id, ...rest, done: !t.done });
    },
    onSuccess: invalidate,
    onError: () => {},
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteTask({ id }), onSuccess: invalidate, onError: () => {} });
  const importTemplate = useMutation({
    mutationFn: () => api.importTaskTemplate({}),
    onSuccess: (r) => {
      invalidate();
      setNotice(r.added > 0 ? `已导入 ${r.added} 项筹备待办，给重要的事设上截止日期吧。` : "模板事项都已经在清单里了。");
    },
    onError: (e) => setNotice(e.message),
  });

  const doneCount = data.tasks.filter((t) => t.done).length;
  const visible = data.tasks.filter((t) => filter === "全部" || (filter === "已完成" ? t.done : !t.done));

  return (
    <div>
      <SectionHead
        title="筹备待办"
        sub={data.tasks.length ? `已完成 ${doneCount} / ${data.tasks.length} 项` : "从订场地到写誓词，一项项打勾"}
        action={<AddButton label="添加待办" onClick={() => setEditing("new")} />}
      />
      {notice && (
        <p role="status" className="mb-3 text-sm text-[var(--dim)]">
          {notice}
        </p>
      )}
      {data.tasks.length === 0 ? (
        <Empty
          text="待办清单还是空的。一键导入 20 项通用筹备清单（订场地、拍婚纱照、发请柬、排座位…），再按你们的节奏改日期。"
          action={
            <>
              <GhostButton label={importTemplate.isPending ? "导入中…" : "导入筹备清单模板"} disabled={importTemplate.isPending} onClick={() => importTemplate.mutate()} />
              <AddButton label="自己添加" onClick={() => setEditing("new")} />
            </>
          }
        />
      ) : (
        <>
          <div className="mb-4">
            <Progress value={doneCount} total={data.tasks.length} color="var(--sage)" />
          </div>
          <div className="mb-4">
            <Chips label="按完成状态筛选" options={["全部", "未完成", "已完成"] as const} value={filter} onChange={setFilter} />
          </div>
          {visible.length === 0 ? (
            <Empty text={filter === "已完成" ? "还没有完成的事项，加油。" : "这一栏已经清空了。"} />
          ) : (
            <ul className="grid gap-2.5">
              {visible.map((t) => {
                const d = daysUntil(t.dueDate);
                const overdue = !t.done && d !== null && d < 0;
                return (
                  <li key={t.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`标记「${t.title}」${t.done ? "未完成" : "已完成"}`}
                        checked={t.done}
                        onChange={() => toggle.mutate(t)}
                        className="mt-1 h-5 w-5 shrink-0 accent-[#7a2233]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-base ${t.done ? "text-[var(--dim)] line-through" : "text-[var(--text)]"}`}>
                          {t.priority === "重要" && !t.done && <span className="mr-1.5 text-[var(--accent)]">●</span>}
                          {t.title}
                        </p>
                        <p className="mt-0.5 text-sm text-[var(--dim)]">
                          {t.category}
                          {t.dueDate && (
                            <span className={overdue ? "font-medium text-red-600 dark:text-red-400" : ""}>
                              {" · "}
                              {overdue ? `已逾期 ${-(d ?? 0)} 天（${t.dueDate}）` : d === 0 && !t.done ? "今天截止" : `${t.dueDate} 截止`}
                            </span>
                          )}
                          {t.note && <span> · {t.note}</span>}
                        </p>
                      </div>
                    </div>
                    <div className="mt-1.5 flex justify-end gap-1 border-t border-[var(--border)] pt-1.5">
                      <button type="button" aria-label={`编辑待办 ${t.title}`} onClick={() => setEditing(t)} className="min-h-9 rounded-full px-3 text-sm text-[var(--accent)]">
                        编辑
                      </button>
                      <DeleteButton label={`删除待办 ${t.title}`} onDelete={() => remove.mutate(t.id)} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 text-center">
            <GhostButton label={importTemplate.isPending ? "导入中…" : "补齐清单模板事项"} disabled={importTemplate.isPending} onClick={() => importTemplate.mutate()} />
          </div>
        </>
      )}
      {editing !== null && (
        <Sheet title={editing === "new" ? "添加待办" : "编辑待办"} onClose={() => setEditing(null)}>
          <TaskForm initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
        </Sheet>
      )}
    </div>
  );
}

/* ---------- app ---------- */

const TABS: Array<{ key: Tab; label: string; icon: string }> = [
  { key: "overview", label: "总览", icon: "♡" },
  { key: "guests", label: "宾客", icon: "✉" },
  { key: "vendors", label: "供应商", icon: "❀" },
  { key: "budget", label: "预算", icon: "¥" },
  { key: "tasks", label: "待办", icon: "✓" },
];

export function App() {
  const [tab, setTab] = useState<Tab>("overview");
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-4">
        {state.isPending && <p className="py-16 text-center text-[var(--dim)]">正在打开筹备台…</p>}
        {state.error && (
          <div className="py-16 text-center">
            <p className="text-[var(--dim)]">数据没加载出来。</p>
            <button type="button" onClick={() => state.refetch()} className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-medium text-[var(--on-accent)]">
              重新加载
            </button>
          </div>
        )}
        {state.data && (
          <>
            {tab === "overview" && <Overview data={state.data} go={setTab} />}
            {tab === "guests" && <Guests data={state.data} />}
            {tab === "vendors" && <Vendors data={state.data} />}
            {tab === "budget" && <Budget data={state.data} />}
            {tab === "tasks" && <Tasks data={state.data} />}
          </>
        )}
      </main>
      <nav aria-label="婚礼筹备模块" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-label={t.label}
              aria-current={tab === t.key ? "page" : undefined}
              onClick={() => setTab(t.key)}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-xs ${
                tab === t.key ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-none">
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
