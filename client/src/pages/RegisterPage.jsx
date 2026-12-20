import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Mail, User } from 'lucide-react';
import useAuth from '../context/useAuth';
import { getApiError } from '../api/client';
import AuthFormField from '../components/AuthFormField';
import FormAlert from '../components/FormAlert';
import NewPasswordFields from '../components/NewPasswordFields';
import Button from '../components/ui/Button';
import { confirmError, isEmail, passwordError } from '../utils/password';

// Same rules as the server, checked here first for instant feedback.
// The server still validates everything.
function validate({ name, email, password, confirmPassword }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Name is required';
  else if (name.trim().length > 60) errors.name = 'Name cannot exceed 60 characters';
  if (!isEmail(email)) errors.email = 'Please provide a valid email address';
  if (passwordError(password)) errors.password = passwordError(password);
  if (confirmError(password, confirmPassword)) errors.confirmPassword = confirmError(password, confirmPassword);
  return errors;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState({ message: '', fieldErrors: {} });

  const handleSubmit = async (e) => {
    e.preventDefault();

    const fieldErrors = validate({ name, email, password, confirmPassword });
    if (Object.keys(fieldErrors).length > 0) {
      setError({ message: '', fieldErrors });
      return;
    }

    setSubmitting(true);
    setError({ message: '', fieldErrors: {} });
    try {
      await register(name, email, password);
      // Keeps the page the user wanted to open, if any, for after signing in.
      navigate('/login', { replace: true, state: { from: location.state?.from, registeredEmail: email.trim() } });
    } catch (err) {
      setError(getApiError(err));
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="mb-8">
        <h1 className="text-[28px] font-semibold text-ink-900 tracking-tight">Create your account</h1>
        <p className="mt-2 text-[15px] text-ink-500">Start getting answers from your documents in minutes.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <FormAlert message={error.message} />

        <AuthFormField
          id="name"
          label="Full name"
          icon={User}
          type="text"
          autoComplete="name"
          required
          autoFocus
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Alice Smith"
          error={error.fieldErrors.name}
        />

        <AuthFormField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={error.fieldErrors.email}
        />

        <NewPasswordFields
          password={password}
          onPassword={setPassword}
          confirmPassword={confirmPassword}
          onConfirmPassword={setConfirmPassword}
          errors={error.fieldErrors}
        />

        <Button type="submit" size="lg" loading={submitting} iconRight={ArrowRight} className="w-full !mt-7">
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-ink-500">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className="font-semibold text-brand-600 hover:text-brand-700 transition">
          Sign in
        </Link>
      </p>
    </>
  );
}
