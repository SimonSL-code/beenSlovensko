import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { InstallHint } from '../components/InstallHint'
import { MyData } from '../components/MyData'
import { VrcholovaImport } from '../components/VrcholovaImport'
import { plural } from '../lib/data'
import { useStore } from '../lib/store'
import { getThemePref, setThemePref, type ThemePref } from '../lib/theme'
import { sb } from '../lib/supabase'

export function Account() {
  const { session, profile, updateProfile, signOut, toast, visits } = useStore()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')

  useEffect(() => {
    setUsername(profile?.username ?? '')
    setDisplayName(profile?.display_name ?? '')
  }, [profile])

  if (!session) {
    const send = async (e: React.FormEvent) => {
      e.preventDefault()
      setBusy(true)
      setErr(null)
      const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${location.origin}/ucet` } })
      setBusy(false)
      if (error) setErr(error.message.includes('rate') ? 'Príliš veľa pokusov, skús o chvíľu.' : error.message)
      else setSent(true)
    }
    const verify = async (e: React.FormEvent) => {
      e.preventDefault()
      setBusy(true)
      setErr(null)
      const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' })
      setBusy(false)
      if (error) setErr('Kód nie je platný alebo vypršal.')
    }
    return (
      <div className="page narrow">
        <h1>Prihlásenie</h1>
        <p>Pošleme ti e-mail s odkazom na prihlásenie, bez hesla. Návštevy sa potom synchronizujú medzi mobilom a PC a môžeš mať verejný profil.</p>
        {visits.size > 0 && <p className="note">V tomto zariadení máš {visits.size} {plural(visits.size, ['miesto', 'miesta', 'miest'])}. Po prihlásení sa prenesú do účtu.</p>}
        {sent ? (
          <div className="card form">
            <h2>Skontroluj e-mail</h2>
            <p>Na adresu {email} sme poslali odkaz na prihlásenie. Otvor ho na tomto zariadení.</p>
            <form className="form" onSubmit={verify}>
              <label>
                Alebo zadaj kód z e-mailu (ak ho e-mail obsahuje)
                <input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} maxLength={10} placeholder="123456" />
              </label>
              <button className="btn btn-ghost" disabled={busy || code.length < 6}>
                Overiť kód
              </button>
            </form>
            {err && <p className="error">{err}</p>}
            <button className="link-btn" onClick={() => setSent(false)}>
              Poslať znova alebo na iný e-mail
            </button>
          </div>
        ) : (
          <form className="card form" onSubmit={send}>
            <label>
              E-mail
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="meno@example.sk" />
            </label>
            <button className="btn btn-primary" disabled={busy}>
              {busy ? 'Posielam…' : 'Poslať prihlasovací odkaz'}
            </button>
            {err && <p className="error">{err}</p>}
            <p className="muted tiny">
              Ako narábame s tvojimi údajmi: <Link to="/sukromie">ochrana súkromia</Link>.
            </p>
          </form>
        )}
        <InstallHint />
        <ThemeSetting />
        <VrcholovaImport />
      </div>
    )
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const msg = await updateProfile({ username: username.trim().toLowerCase(), display_name: displayName.trim() || null })
    setErr(msg)
    if (!msg) toast('Profil je uložený')
  }
  const shareUrl = profile ? `${location.origin}/u/${profile.username}` : ''
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Môj Been Slovensko', url: shareUrl })
      else {
        await navigator.clipboard.writeText(shareUrl)
        toast('Odkaz je skopírovaný')
      }
    } catch {
      /* zrušené */
    }
  }

  return (
    <div className="page narrow">
      <h1>Účet</h1>
      <p className="muted">Prihlásený ako {session.user.email}</p>
      {profile && (
        <>
          <form className="card form" onSubmit={save}>
            <label>
              Používateľské meno (v odkaze na profil)
              <input value={username} onChange={(e) => setUsername(e.target.value)} pattern="[a-z0-9_.\-]{3,30}" required />
            </label>
            <label>
              Zobrazované meno
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} placeholder="napr. Šimon z Ľubovne" />
            </label>
            <button className="btn btn-primary">Uložiť</button>
            {err && <p className="error">{err}</p>}
          </form>
          <div className="card form">
            <label className="switch">
              <input
                type="checkbox"
                checked={profile.is_public}
                onChange={async (e) => {
                  const m = await updateProfile({ is_public: e.target.checked })
                  if (m) toast(m)
                }}
              />
              <span>Verejný profil (zobrazí sa v rebríčku a dá sa sledovať)</span>
            </label>
            {profile.is_public && (
              <div className="share">
                <Link to={`/u/${profile.username}`}>{shareUrl}</Link>
                <button className="btn btn-soft" onClick={share}>
                  <Icon name="share" size={18} />
                  Zdieľať profil
                </button>
              </div>
            )}
          </div>
        </>
      )}
      <InstallHint />
      <ThemeSetting />
      <VrcholovaImport />
      <MyData />
      <p>
        <Link className="btn btn-soft" to="/navrh">
          <Icon name="plus" size={18} />
          {profile?.is_admin ? 'Návrhy miest a hlásenia chýb' : 'Navrhnúť nové miesto'}
        </Link>
      </p>
      <button className="btn btn-ghost" onClick={signOut}>
        Odhlásiť sa
      </button>
    </div>
  )
}

function ThemeSetting() {
  const [pref, setPref] = useState<ThemePref>(getThemePref)
  const opts: [ThemePref, string][] = [
    ['auto', 'Systém'],
    ['light', 'Svetlý'],
    ['dark', 'Tmavý'],
  ]
  return (
    <section className="card form">
      <h2>Vzhľad</h2>
      <div className="seg" style={{ marginBottom: 0 }} role="radiogroup" aria-label="Farebný režim">
        {opts.map(([v, l]) => (
          <button
            key={v}
            role="radio"
            aria-checked={pref === v}
            className={pref === v ? 'on' : ''}
            onClick={() => {
              setPref(v)
              setThemePref(v)
            }}
          >
            {l}
          </button>
        ))}
      </div>
    </section>
  )
}
