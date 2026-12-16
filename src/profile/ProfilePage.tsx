import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { changePassword, updateMyProfile } from '../data/api';
import { useData } from '../data/DataProvider';
import { kyivToday } from '../lib/dates';
import { parseNum } from '../lib/format';
import { currentPeriod } from '../lib/money';
import { useToast } from '../shell/Toast';

const pctFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

export function ProfilePage() {
  const { me, session, refreshMe, signOut } = useAuth();
  const { data, reload } = useData();
  const toast = useToast();
  const [name, setName] = useState(me?.display_name ?? '');
  const [initial, setInitial] = useState(me?.initial ?? '');
  const [tax, setTax] = useState(me?.tax_pct == null ? '' : String(me.tax_pct));
  const [pErr, setPErr] = useState('');
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const [wErr, setWErr] = useState('');
  if (!me) return null;

  const share = currentPeriod(data.periods, kyivToday())?.parts[me.id] ?? 0;

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    const t = tax.trim() === '' ? null : parseNum(tax);
    if (!name.trim()) return setPErr('Enter a display name.');
    if (!initial.trim()) return setPErr('Enter an initial.');
    if (t !== null && !(t >= 0 && t <= 100)) return setPErr('Tax must be a number from 0 to 100.');
    setPErr('');
    try {
      await updateMyProfile(me!.id, { display_name: name.trim(), initial: initial.trim().toUpperCase(), tax_pct: t });
      await Promise.all([refreshMe(), reload()]);
      toast.show('Profile saved');
    } catch (x) {
      setPErr(x instanceof Error ? x.message : String(x));
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (pw1 !== pw2) return setWErr("Passwords don't match.");
    if (pw1.length < 8) return setWErr('Use at least 8 characters.');
    setWErr('');
    try {
      await changePassword(pw1);
      setPw1('');
      setPw2('');
      toast.show('Password changed');
    } catch (x) {
      setWErr(x instanceof Error ? x.message : String(x));
    }
  }

  return (
    <section>
      <div className="vh">
        <div>
          <h1>Profile</h1>
          <p className="sub">Your name, your tax and your password. Shares change in Settings, for all three partners at once.</p>
        </div>
        <div className="acts"><button className="btn" type="button" onClick={() => void signOut()}>Sign out</button></div>
      </div>
      <div className="prof">
        <form className="pn side" onSubmit={saveProfile} noValidate>
          <h2>You</h2>
          <dl className="trio prof-facts">
            <div><dt>Email</dt><dd>{session?.user.email}</dd></div>
            <div><dt>Current share</dt><dd>{pctFmt.format(share)}%</dd></div>
          </dl>
          <div className="g2">
            <label>Display name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" /></label>
            <label>Initial<input value={initial} maxLength={2} onChange={(e) => setInitial(e.target.value)} autoComplete="off" /></label>
          </div>
          <label>Tax, %<input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0" autoComplete="off" /></label>
          <p className="hint">Only you change your own. Leave it empty or 0 if you don’t pay tax. Wallet will use it to show what you keep after tax.</p>
          <p className="err" role="alert">{pErr}</p>
          <div className="acts"><button className="btn pri" type="submit">Save profile</button></div>
        </form>
        <form className="pn side" onSubmit={savePassword} noValidate>
          <h2>Password</h2>
          <label>New password<input type="password" autoComplete="new-password" value={pw1} onChange={(e) => setPw1(e.target.value)} /></label>
          <label>Repeat new password<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></label>
          <p className="err" role="alert">{wErr}</p>
          <div className="acts"><button className="btn" type="submit" disabled={!pw1 || !pw2}>Change password</button></div>
          <p className="hint">Forgot it later? Max can set a new one in Supabase.</p>
        </form>
      </div>
    </section>
  );
}
