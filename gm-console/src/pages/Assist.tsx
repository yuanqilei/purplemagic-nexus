import { useState } from "react";
import { ShieldCheck, Sliders, Users, Plus, Trash2, Check } from "lucide-react";
import { useLive } from "../api/context";
import type { PageProps } from "../ui";

type FeatureKey = "pick" | "sell" | "disjoint" | "exclear";
type GradeKey = "common" | "uncommon" | "rare" | "unique" | "epic";

type AssistOverride = {
  account: string;
  note: string;
  features: Record<FeatureKey, boolean>;
  updatedAt: string;
};

const FEATURE_META: { key: FeatureKey; label: string; desc: string }[] = [
  { key: "pick", label: "一键拾取 (pick)", desc: "自动拾取地面掉落物品，支持按品级过滤与幂等请求" },
  { key: "sell", label: "一键出售 (sell)", desc: "预览 → 8 秒内确认 → 提交出售，背包变动自动返回 stale" },
  { key: "disjoint", label: "一键分解 (disjoint)", desc: "按同品级重扫背包槽位后分解，防止误分高价值装备" },
  { key: "exclear", label: "扩展清图 (exclear)", desc: "扩展辅助功能位（默认关闭，按需对测试账号单独开放）" },
];

const GRADE_META: { key: GradeKey; label: string }[] = [
  { key: "common", label: "普通(白)" },
  { key: "uncommon", label: "高级(蓝)" },
  { key: "rare", label: "稀有(紫)" },
  { key: "unique", label: "神器(粉)" },
  { key: "epic", label: "史诗(橙)" },
];

const INITIAL_OVERRIDES: AssistOverride[] = [
  {
    account: "xianren001",
    note: "测试白名单",
    features: { pick: true, sell: true, disjoint: true, exclear: true },
    updatedAt: "2026-12-07 15:30:00",
  },
  {
    account: "player_demo",
    note: "禁止出售防误操作",
    features: { pick: true, sell: false, disjoint: true, exclear: false },
    updatedAt: "2026-12-06 21:10:00",
  },
];

export function AssistPage({ notify }: PageProps) {
  const api = useLive();
  const [tab, setTab] = useState<"policy" | "overrides" | "status">("policy");

  // Global defaults
  const [defaults, setDefaults] = useState<Record<FeatureKey, boolean>>({
    pick: true,
    sell: false,
    disjoint: true,
    exclear: false,
  });
  const [capRequired, setCapRequired] = useState(true);
  const [grades, setGrades] = useState<Record<"pick" | "sell" | "disjoint", GradeKey[]>>({
    pick: ["common", "uncommon", "rare", "unique", "epic"],
    sell: ["common", "uncommon"],
    disjoint: ["rare"],
  });

  // Per-account overrides
  const [overrides, setOverrides] = useState<AssistOverride[]>(INITIAL_OVERRIDES);
  const [search, setSearch] = useState("");
  const [newAccount, setNewAccount] = useState("");
  const [newNote, setNewNote] = useState("");

  const toggleGrade = (bucket: "pick" | "sell" | "disjoint", grade: GradeKey) => {
    setGrades((prev) => {
      const list = prev[bucket];
      const next = list.includes(grade) ? list.filter((g) => g !== grade) : [...list, grade];
      return { ...prev, [bucket]: next };
    });
  };

  const saveGlobal = () => {
    notify(api ? "已提交内辅全局策略配置" : "演示模式：已保存内辅全局功能位与品级过滤");
  };

  const addOverride = () => {
    const acc = newAccount.trim();
    if (!acc) {
      notify("请输入要覆盖权限的账号名");
      return;
    }
    if (overrides.some((o) => o.account.toLowerCase() === acc.toLowerCase())) {
      notify(`账号 ${acc} 已存在覆盖记录`);
      return;
    }
    setOverrides((prev) => [
      {
        account: acc,
        note: newNote.trim() || "手动覆盖",
        features: { ...defaults },
        updatedAt: new Date().toLocaleString("zh-CN"),
      },
      ...prev,
    ]);
    setNewAccount("");
    setNewNote("");
    notify(`已为账号 ${acc} 添加内辅权限覆盖`);
  };

  const toggleOverrideFeature = (account: string, key: FeatureKey) => {
    setOverrides((prev) =>
      prev.map((o) =>
        o.account !== account
          ? o
          : {
              ...o,
              features: { ...o.features, [key]: !o.features[key] },
              updatedAt: new Date().toLocaleString("zh-CN"),
            },
      ),
    );
  };

  const removeOverride = (account: string) => {
    if (!window.confirm(`确认移除账号 ${account} 的单独权限覆盖（恢复跟随全服默认）？`)) return;
    setOverrides((prev) => prev.filter((o) => o.account !== account));
    notify(`已移除 ${account} 的权限覆盖`);
  };

  const filteredOverrides = overrides.filter((o) => {
    const q = search.trim().toLowerCase();
    return !q || `${o.account} ${o.note}`.toLowerCase().includes(q);
  });

  return (
    <section className="page-stack">
      <div className="s4-char-nav-bar" style={{ marginBottom: 16 }}>
        <div className="s4-char-tabs" role="tablist" aria-label="内辅管理分类">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "policy"}
            className={tab === "policy" ? "active" : ""}
            onClick={() => setTab("policy")}
          >
            <Sliders size={14} />
            全局功能位与策略
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "overrides"}
            className={tab === "overrides" ? "active" : ""}
            onClick={() => setTab("overrides")}
          >
            <Users size={14} />
            账号权限覆盖 ({overrides.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "status"}
            className={tab === "status" ? "active" : ""}
            onClick={() => setTab("status")}
          >
            <ShieldCheck size={14} />
            版本与协议状态
          </button>
        </div>
      </div>

      {tab === "policy" && (
        <div className="page-stack" style={{ gap: 16 }}>
          <div className="glass content-panel" style={{ padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0 }}>全服默认功能位</h3>
                <p className="subtle" style={{ margin: "4px 0 0" }}>
                  对应 /gm/assist-permission 下发给内辅客户端（xkr32）的默认功能开关。
                </p>
              </div>
              <button type="button" className="primary" onClick={saveGlobal}>
                <Check size={14} />
                保存全局策略
              </button>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              {FEATURE_META.map((f) => (
                <div
                  key={f.key}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 16,
                    padding: "12px 14px",
                    borderRadius: 6,
                    border: "1px solid var(--s4-border)",
                    background: "var(--s4-raised)",
                  }}
                >
                  <div>
                    <strong style={{ display: "block", fontSize: 13 }}>{f.label}</strong>
                    <span className="subtle">{f.desc}</span>
                  </div>
                  <button
                    type="button"
                    className={defaults[f.key] ? "primary" : "secondary"}
                    onClick={() => setDefaults((p) => ({ ...p, [f.key]: !p[f.key] }))}
                  >
                    {defaults[f.key] ? "已开启" : "已关闭"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="glass content-panel" style={{ padding: 20 }}>
            <h3 style={{ margin: "0 0 6px" }}>身份绑定与安全校验</h3>
            <p className="subtle" style={{ margin: "0 0 14px" }}>
              控制 /gm/assist/session 短期能力串（X-Moke-Assist-Cap）是否强制校验（对应 DNFBRIDGE_ASSIST_CAP_REQUIRED）。
            </p>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 14px",
                borderRadius: 6,
                border: "1px solid var(--s4-border)",
                background: "var(--s4-raised)",
              }}
            >
              <div>
                <strong style={{ display: "block", fontSize: 13 }}>强制校验能力串 (CAP_REQUIRED)</strong>
                <span className="subtle">开启后，内辅必须绑定账号 + 在线角色 + 设备指纹获取短期能力串方可执行命令。</span>
              </div>
              <button
                type="button"
                className={capRequired ? "primary" : "secondary"}
                onClick={() => setCapRequired((v) => !v)}
              >
                {capRequired ? "强制校验：开" : "强制校验：关"}
              </button>
            </div>
          </div>

          <div className="glass content-panel" style={{ padding: 20 }}>
            <h3 style={{ margin: "0 0 6px" }}>三套独立品级过滤默认配置</h3>
            <p className="subtle" style={{ margin: "0 0 14px" }}>
              拾取（PickGrades）、出售（SellGrades）、分解（DisjointGrades）三套品级相互独立，互不干扰。
            </p>
            <div style={{ display: "grid", gap: 12 }}>
              {(
                [
                  ["pick", "拾取品级 (PickGrades)"],
                  ["sell", "出售品级 (SellGrades)"],
                  ["disjoint", "分解品级 (DisjointGrades)"],
                ] as const
              ).map(([bucket, title]) => (
                <div
                  key={bucket}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 14px",
                    borderRadius: 6,
                    border: "1px solid var(--s4-border)",
                    background: "var(--s4-raised)",
                  }}
                >
                  <strong style={{ fontSize: 13 }}>{title}</strong>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {GRADE_META.map((g) => {
                      const active = grades[bucket].includes(g.key);
                      return (
                        <button
                          key={g.key}
                          type="button"
                          className={active ? "primary" : "secondary"}
                          style={{ padding: "4px 10px", fontSize: 12 }}
                          onClick={() => toggleGrade(bucket, g.key)}
                        >
                          {g.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "overrides" && (
        <div className="page-stack" style={{ gap: 16 }}>
          <div className="glass content-panel" style={{ padding: 18 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "end" }}>
              <label style={{ flex: "1 1 180px" }}>
                账号名
                <input
                  value={newAccount}
                  onChange={(e) => setNewAccount(e.target.value)}
                  placeholder="输入玩家账号名"
                />
              </label>
              <label style={{ flex: "1 1 200px" }}>
                备注
                <input
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="如：测试白名单 / 禁用出售"
                />
              </label>
              <button type="button" className="primary" onClick={addOverride}>
                <Plus size={14} />
                添加覆盖
              </button>
            </div>
          </div>

          <div className="table-panel glass">
            <div className="toolbar" style={{ padding: "14px 18px" }}>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索账号名或备注"
                style={{ minWidth: 240 }}
              />
              <span className="subtle">共 {filteredOverrides.length} 条覆盖记录</span>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>账号</th>
                    <th>备注</th>
                    <th>拾取</th>
                    <th>出售</th>
                    <th>分解</th>
                    <th>清图</th>
                    <th>更新时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOverrides.map((o) => (
                    <tr key={o.account}>
                      <td><strong>{o.account}</strong></td>
                      <td>{o.note}</td>
                      {(["pick", "sell", "disjoint", "exclear"] as FeatureKey[]).map((k) => (
                        <td key={k}>
                          <button
                            type="button"
                            className={o.features[k] ? "primary" : "secondary"}
                            style={{ padding: "3px 9px", fontSize: 12 }}
                            onClick={() => toggleOverrideFeature(o.account, k)}
                          >
                            {o.features[k] ? "开" : "关"}
                          </button>
                        </td>
                      ))}
                      <td className="subtle">{o.updatedAt}</td>
                      <td>
                        <button
                          type="button"
                          className="text-button"
                          onClick={() => removeOverride(o.account)}
                        >
                          <Trash2 size={14} />
                          移除
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredOverrides.length === 0 && (
                    <tr>
                      <td colSpan={8} className="subtle" style={{ textAlign: "center", padding: 24 }}>
                        暂无匹配的账号权限覆盖记录
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "status" && (
        <div className="glass content-panel" style={{ padding: 20 }}>
          <h3 style={{ margin: "0 0 12px" }}>内辅版本与协议基线</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            <div style={{ padding: 14, borderRadius: 6, border: "1px solid var(--s4-border)", background: "var(--s4-raised)" }}>
              <small className="subtle">内辅客户端版本</small>
              <strong style={{ display: "block", fontSize: 18, marginTop: 6 }}>v1.0.0.12 (xkr32)</strong>
            </div>
            <div style={{ padding: 14, borderRadius: 6, border: "1px solid var(--s4-border)", background: "var(--s4-raised)" }}>
              <small className="subtle">命令回执协议</small>
              <strong style={{ display: "block", fontSize: 18, marginTop: 6 }}>@A1 JSON / 40位 SHA1</strong>
            </div>
            <div style={{ padding: 14, borderRadius: 6, border: "1px solid var(--s4-border)", background: "var(--s4-raised)" }}>
              <small className="subtle">出售 / 分解防误操作</small>
              <strong style={{ display: "block", fontSize: 18, marginTop: 6 }}>预览 → 8 秒确认 → 幂等</strong>
            </div>
            <div style={{ padding: 14, borderRadius: 6, border: "1px solid var(--s4-border)", background: "var(--s4-raised)" }}>
              <small className="subtle">后端接口模式</small>
              <strong style={{ display: "block", fontSize: 18, marginTop: 6 }}>{api ? "已连接网关" : "前端演示模式"}</strong>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
