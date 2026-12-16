import { useState, type FormEvent } from 'react';
import { supabase, localSignIn, localSignUp, toAppUser, type AppUser } from '../lib/cloud';
import { Button, Icon } from '../ui/kit';

type Mode = 'signin' | 'signup' | 'reset' | 'newpass';

export function AuthScreen({ onUser, recovery, onRecovered }: { onUser: (u: AppUser) => void; recovery?: boolean; onRecovered?: () => void }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'newpass' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const cloud = !!supabase;

  const redirect = window.location.origin + window.location.pathname;

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setInfo('');
    if (mode !== 'newpass' && !/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid email address.');
    if ((mode === 'signup' || mode === 'newpass' || mode === 'signin') && pass.length < (mode === 'signin' ? 1 : 8)) return setErr(mode === 'signin' ? 'Enter your password.' : 'Use at least 8 characters for your password.');
    if (mode === 'signup' && !name.trim()) return setErr('Tell us what to call you.');
    setBusy(true);
    try {
      if (!cloud) {
        if (mode === 'signup') onUser(await localSignUp(email.trim(), pass, name.trim()));
        else if (mode === 'signin') onUser(await localSignIn(email.trim(), pass));
        else setErr('Password reset needs a cloud account. On this phone-only setup, create a new account instead.');
        return;
      }
      if (mode === 'signin') {
        const { data, error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) throw error; if (data.user) onUser(toAppUser(data.user));
      } else if (mode === 'signup') {
        const { data, error } = await supabase!.auth.signUp({ email: email.trim(), password: pass, options: { data: { name: name.trim() }, emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session && data.user) onUser(toAppUser(data.user));
        else { setInfo('Almost there. We sent you an email: tap the link in it to confirm your account, then sign in here.'); setMode('signin'); }
      } else if (mode === 'reset') {
        const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), { redirectTo: redirect });
        if (error) throw error; setInfo('Check your email for a link to set a new password.');
      } else if (mode === 'newpass') {
        const { data, error } = await supabase!.auth.updateUser({ password: pass });
        if (error) throw error; onRecovered?.(); if (data.user) onUser(toAppUser(data.user));
      }
    } catch (e) {
      const m = (e as Error).message || 'Something went wrong.';
      setErr(/Invalid login/i.test(m) ? 'Wrong email or password.' : /Email not confirmed/i.test(m) ? 'Please confirm your email first. Check your inbox for the link.' : /fetch|network/i.test(m) ? 'No connection. Check your internet and try again.' : m);
    } finally { setBusy(false); }
  }

  const titles: Record<Mode, [string, string]> = {
    signin: ['Welcome back', 'Sign in to pick up where you left off.'],
    signup: ['Create account', 'Your trainings and progress are saved to your account.'],
    reset: ['Reset password', 'We’ll email you a link to set a new one.'],
    newpass: ['New password', 'Choose a new password for your account.'],
  };

  return (
    <div className="auth">
      <div className="auth-glow" style={{ width: 360, height: 360, background: 'var(--night-500)', opacity: 0.5, left: -140, top: -60 }} />
      <div className="auth-glow" style={{ width: 300, height: 300, background: 'var(--orchid)', opacity: 0.3, right: -120, top: 120 }} />
      <div className="auth-glow" style={{ width: 300, height: 300, background: 'var(--mint)', opacity: 0.16, left: 40, bottom: -160 }} />
      <div className="statusbar-space" />
      <form onSubmit={submit} className="col gap-24" style={{ position: 'relative', zIndex: 1, padding: '48px 24px calc(var(--sab) + 24px)', maxWidth: 480, width: '100%', margin: '0 auto', flex: 1 }}>
        <div className="col gap-16" style={{ alignItems: 'flex-start' }}>
          <div className="logo"><Icon name="dumbbell" size={36} /></div>
          <div className="col gap-8">
            <div className="label-m t-accent">Gym Bro</div>
            <div className="display-l">{titles[mode][0]}</div>
            <div className="body-m t-secondary">{titles[mode][1]}</div>
          </div>
        </div>

        {!cloud && <div className="info-box"><b style={{ color: 'var(--text-primary)' }}>Phone-only mode.</b> Cloud sync isn’t connected yet, so your account and data are saved on this phone.</div>}
        {err && <div className="error-box" role="alert">{err}</div>}
        {info && <div className="info-box" style={{ color: 'var(--accent)', background: 'var(--accent-subtle)' }}>{info}</div>}

        <div className="col gap-16">
          {mode === 'signup' && (
            <label className="field"><span>Name</span><input className="input" autoComplete="given-name" placeholder="Dacjan" value={name} onChange={(e) => setName(e.target.value)} /></label>
          )}
          {mode !== 'newpass' && (
            <label className="field"><span>Email</span><input className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          )}
          {mode !== 'reset' && (
            <label className="field">
              <span>{mode === 'newpass' ? 'New password' : 'Password'}</span>
              <div style={{ position: 'relative' }}>
                <input className="input" type={show ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} placeholder={mode === 'signin' ? 'Your password' : 'At least 8 characters'} value={pass} onChange={(e) => setPass(e.target.value)} style={{ paddingRight: 72 }} />
                <button type="button" className="link" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 16, top: 12 }}>{show ? 'Hide' : 'Show'}</button>
              </div>
            </label>
          )}
          {mode === 'signin' && cloud && <button type="button" className="link" style={{ alignSelf: 'flex-end' }} onClick={() => { setMode('reset'); setErr(''); setInfo(''); }}>Forgot password?</button>}
        </div>

        <div className="col gap-16" style={{ marginTop: 'auto' }}>
          <Button type="submit" block glow busy={busy}>{mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send link' : 'Save password'}</Button>
          {mode === 'signin' && <div className="body-s t-muted" style={{ textAlign: 'center' }}>New here? <button type="button" className="link" onClick={() => { setMode('signup'); setErr(''); setInfo(''); }}>Create an account</button></div>}
          {(mode === 'signup' || mode === 'reset') && <div className="body-s t-muted" style={{ textAlign: 'center' }}>Already have an account? <button type="button" className="link" onClick={() => { setMode('signin'); setErr(''); }}>Sign in</button></div>}
        </div>
      </form>
    </div>
  );
}
