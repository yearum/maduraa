import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Store,
  Eye,
  EyeOff,
  ArrowRightToLine,
  CircleAlert,
} from 'lucide-react'
import { useAuth } from '../contexts/useAuth'
import { getAuthErrorMessage, validateUsername } from '../services/authService'
import './LoginPage.css'

function LoginPage() {
  const navigate = useNavigate()
  const { signIn, user, loading } = useAuth()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [usernameError, setUsernameError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [submitMessage, setSubmitMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!loading && user) {
      navigate('/dashboard', { replace: true })
    }
  }, [loading, navigate, user])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setUsernameError('')
    setPasswordError('')
    setSubmitMessage('')

    const validationMessage = validateUsername(username)

    if (validationMessage) {
      setUsernameError(validationMessage)
    }

    if (!password) {
      setPasswordError('Kata sandi wajib diisi.')
    }

    if (validationMessage || !password) return

    setIsSubmitting(true)

    try {
      await signIn(username.trim(), password)
      navigate('/dashboard', { replace: true })
    } catch (error) {
      setSubmitMessage(getAuthErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <header className="login-header">
          <h1 id="login-title">Masuk ke Akun Warung</h1>
          <p>Catat transaksi dan pantau omzet warung dengan mudah</p>
        </header>

        {submitMessage && (
          <div className="login-alert" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{submitMessage}</span>
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="login-field">
            <label htmlFor="username">Username</label>

            <div className="login-input-wrap">
              <input
                id="username"
                name="username"
                type="text"
                placeholder="Masukkan username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value)
                  setUsernameError('')
                  setSubmitMessage('')
                }}
                autoComplete="username"
                aria-invalid={Boolean(usernameError)}
                aria-describedby={usernameError ? 'username-error' : undefined}
                required
              />
              <Store size={16} aria-hidden="true" />
            </div>

            {usernameError && (
              <p className="password-hint" id="username-error">
                <CircleAlert size={12} aria-hidden="true" />
                {usernameError}
              </p>
            )}
          </div>

          <div className="login-field">
            <label htmlFor="password">Kata Sandi</label>

            <div className="login-input-wrap">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Masukkan kata sandi"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setPasswordError('')
                  setSubmitMessage('')
                }}
                autoComplete="current-password"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? 'password-error' : undefined}
                required
              />

              <button
                type="button"
                className="login-eye"
                aria-label={
                  showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'
                }
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            {passwordError && (
              <p className="password-hint" id="password-error">
                <CircleAlert size={12} aria-hidden="true" />
                {passwordError}
              </p>
            )}
          </div>

          <button
            className="login-submit"
            type="submit"
            disabled={isSubmitting || loading}
            aria-busy={isSubmitting}
          >
            <span>{isSubmitting ? 'Sedang masuk...' : 'Masuk ke Warung'}</span>
            <ArrowRightToLine size={17} />
          </button>
        </form>

        <aside className="login-help">
          <p>Gunakan username dan kata sandi akun yang telah terdaftar.</p>
          <strong>Masuk menggunakan akun yang terdaftar pada sistem.</strong>
        </aside>
      </section>
    </main>
  )
}

export default LoginPage
