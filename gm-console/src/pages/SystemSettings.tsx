import { useEffect, useState } from "react";
import { Atom, Eye, EyeOff, KeyRound, LoaderCircle, RefreshCw, Settings2 } from "lucide-react";
import { useLive } from "../api/context";
import type { PageProps } from "../ui";

function randomAdminPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function SystemSettings({ state, notify }: PageProps) {
  const live = useLive();
  const [demoMode, setDemoMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMessage, setPwdMessage] = useState("");
  const supported = !live || !!state.api?.features["system.settings"];
  const policy = state.api?.systemSettings;
  const enabled = live ? !!policy?.carbonMode : demoMode;
  useEffect(() => {
    if (live && supported) void live.guard(() => live.systemSettings());
    return () => live?.cancelScope("systemSettings");
  }, [live, supported]);
  async function change(enabled: boolean) {
    setSaving(true); setMessage("");
    try {
      if (live) await live.systemSettings(enabled);
      else setDemoMode(enabled);
      setMessage(enabled ? "碳铀模式已开启，全局生效" : "碳铀模式已关闭");
    } catch (e) { setMessage((e as Error).message); }
    finally { setSaving(false); }
  }
  async function resetAdminPassword() {
    const pwd = newPassword.trim();
    if (pwd.length < 8) {
      setPwdMessage("新管理员密码至少需要 8 位字符");
      return;
    }
    if (pwd !== confirmPassword.trim()) {
      setPwdMessage("两次输入的密码不一致");
      return;
    }
    if (!window.confirm("确认重置 GM 管理员登录密码？重置后旧密码将失效。")) return;
    setPwdSaving(true);
    setPwdMessage("");
    try {
      if (!live) {
        setPwdMessage("演示模式：管理员密码已重置（真实环境将同步写入服务端配置）");
        notify("演示模式：已重置 GM 管理员密码");
        setNewPassword("");
        setConfirmPassword("");
        return;
      }
      await live.http.post("/api/auth/password", { password: pwd });
      setPwdMessage("管理员密码已更新，下次登录请使用新密码");
      notify("管理员密码已更新");
      setNewPassword("");
      setConfirmPassword("");
    } catch (e) {
      setPwdMessage((e as Error).message || "当前后端版本暂不支持网页端直接修改，请使用部署工具「重置 GM 管理 Token」");
    } finally {
      setPwdSaving(false);
    }
  }
  return <div className="form-layout">
    <section className="glass content-panel">
      <div className="panel-heading"><h2><Settings2 size={18} /> 系统设置</h2></div>
      <div className="form-section">
        <h3><Atom size={18} /> 碳铀模式</h3>
        <p>开启后，角色在线时也可修改物品、任务、名字、成长、金币、邮件和仓库。保存后对所有 GM 会话生效。</p>
        <p className="muted">直接写入数据库，不踢下线。游戏内存不会同步刷新，后续游戏存档可能覆盖修改。</p>
        <label className="checkline">
          <input className="checkbox" type="checkbox" role="switch" aria-label="碳铀模式"
            checked={enabled} disabled={!supported || saving || (!!live && !policy)}
            onChange={e => void change(e.target.checked)} />
          {enabled ? "已开启" : "已关闭"}
          {saving && <LoaderCircle size={16} className="spin" />}
        </label>
        {!supported && <p className="muted">更新管理网关后可使用系统设置。</p>}
        {message && <p role="status">{message}</p>}
      </div>
      <div className="form-section" style={{ marginTop: 20, paddingTop: 20, borderTop: "1px solid var(--s4-border)" }}>
        <h3><KeyRound size={18} /> 重置 GM 管理员密码 / Token</h3>
        <p>修改或随机生成新的 GM 后台登录凭证；如忘记密码，也可在部署工具中直接执行「重置 GM 管理 Token」。</p>
        <div style={{ display: "grid", gap: 12, maxWidth: 460, marginTop: 12 }}>
          <label>
            新密码 / Token
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <input
                type={showPwd ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="至少 8 位，或点击右侧随机生成"
                autoComplete="new-password"
                style={{ flex: 1 }}
              />
              <button type="button" className="secondary" onClick={() => setShowPwd((v) => !v)} aria-label="显示或隐藏密码">
                {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  const g = randomAdminPassword();
                  setNewPassword(g);
                  setConfirmPassword(g);
                  setShowPwd(true);
                }}
              >
                <RefreshCw size={14} />
                随机生成
              </button>
            </div>
          </label>
          <label>
            确认新密码
            <input
              type={showPwd ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="再次输入新密码"
              autoComplete="new-password"
              style={{ marginTop: 6, width: "100%" }}
            />
          </label>
          <div>
            <button type="button" className="primary" disabled={pwdSaving} onClick={() => void resetAdminPassword()}>
              {pwdSaving ? "正在提交…" : "保存新管理员密码"}
            </button>
          </div>
          {pwdMessage && <p role="status">{pwdMessage}</p>}
        </div>
      </div>
    </section>
  </div>;
}
