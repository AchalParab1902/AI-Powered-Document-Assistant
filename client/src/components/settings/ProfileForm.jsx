import { useRef, useState } from 'react';
import { AtSign, Camera, Mail, Trash2, User } from 'lucide-react';
import { getApiError } from '../../api/client';
import { deletePhoto, updateProfile, uploadPhoto } from '../../api/profile';
import useAuth from '../../context/useAuth';
import { PHOTO_TYPES, toProfilePhoto } from '../../utils/image';
import AuthFormField from '../AuthFormField';
import DeleteModal from '../DeleteModal';
import FormAlert from '../FormAlert';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';
import EmailModal from './EmailModal';

function PhotoPicker() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState(false); // the question is open
  const [error, setError] = useState('');
  const hasPhoto = Boolean(user.photoUpdatedAt);

  async function handleFile(e) {
    const file = e.target.files[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const photo = await toProfilePhoto(file);
      setUser(await uploadPhoto(photo));
      toast.success('Profile photo updated');
    } catch (err) {
      // Our own messages about the file, or a failed request.
      setError(err.isAxiosError ? getApiError(err).message : err.message);
    }
    setUploading(false);
  }

  return (
    <div>
      <div className="flex items-center gap-4 sm:gap-5">
        <Avatar className={`w-20 h-20 text-2xl transition-opacity ${uploading ? 'opacity-50' : ''}`} />
        <div>
          <div className="flex flex-wrap gap-2">
            <input ref={inputRef} type="file" accept={PHOTO_TYPES.join()} onChange={handleFile} className="hidden" aria-label="Profile photo" />
            <Button variant="secondary" size="sm" icon={Camera} loading={uploading} onClick={() => inputRef.current.click()}>
              {uploading ? 'Uploading…' : hasPhoto ? 'Change photo' : 'Upload photo'}
            </Button>
            {hasPhoto && (
              <Button variant="ghost" size="sm" icon={Trash2} disabled={uploading} onClick={() => setRemoving(true)}>
                Remove
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs text-ink-500">JPG, PNG or WebP. The middle of the picture is used.</p>
        </div>
      </div>
      {error && (
        <div className="mt-4">
          <FormAlert message={error} onDismiss={() => setError('')} />
        </div>
      )}
      {removing && (
        <DeleteModal
          title="Remove your photo?"
          description="Your initials will be shown instead."
          confirmLabel="Remove photo"
          onDelete={async () => {
            setUser(await deletePhoto());
            toast.success('Profile photo removed');
          }}
          onClose={() => setRemoving(false)}
        />
      )}
    </div>
  );
}

// Same rules as the server, checked here first for instant feedback.
function validate({ name, username }) {
  const errors = {};
  if (!name) errors.name = 'Name is required';
  if (username && (username.length < 3 || username.length > 30)) errors.username = 'Username must be 3 to 30 characters';
  else if (username && !/^[a-z0-9]+([._][a-z0-9]+)*$/.test(username)) {
    errors.username = 'Use only letters, numbers, and single dots or underscores in between';
  }
  return errors;
}

const NO_ERROR = { message: '', fieldErrors: {} };

function DetailsForm({ onChangeEmail }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [username, setUsername] = useState(user.username ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(NO_ERROR);

  const clearError = (field) => setError((e) => ({ ...e, fieldErrors: { ...e.fieldErrors, [field]: undefined } }));

  const next = { name: name.trim(), username: username.trim().toLowerCase() };
  const changed = next.name !== user.name || next.username !== (user.username ?? '');

  function show(saved) {
    setName(saved.name);
    setUsername(saved.username ?? '');
    setError(NO_ERROR);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!changed || saving) return;
    const fieldErrors = validate(next);
    if (Object.keys(fieldErrors).length > 0) {
      setError({ message: '', fieldErrors });
      return;
    }
    setSaving(true);
    setError(NO_ERROR);
    try {
      const saved = await updateProfile(next);
      setUser(saved);
      show(saved);
      toast.success('Profile saved');
    } catch (err) {
      const { message, fieldErrors: details } = getApiError(err);
      // A problem with one field is shown at that field only.
      setError({ message: details.name || details.username ? '' : message, fieldErrors: details });
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <FormAlert message={error.message} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <AuthFormField
          id="name"
          label="Full name"
          icon={User}
          autoComplete="name"
          required
          maxLength={60}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            clearError('name');
          }}
          error={error.fieldErrors.name}
        />
        <AuthFormField
          id="username"
          label="Username"
          icon={AtSign}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={30}
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            clearError('username');
          }}
          placeholder="Choose a username"
          hint="Optional. Letters, numbers, dots and underscores."
          error={error.fieldErrors.username}
        />
      </div>
      <AuthFormField
        id="email"
        label="Email address"
        labelAction={
          <button type="button" onClick={onChangeEmail} className="text-sm font-medium text-brand-600 hover:text-brand-700 transition">
            Change email
          </button>
        }
        icon={Mail}
        type="email"
        value={user.email}
        readOnly
        disabled
        hint="You sign in with this address."
      />
      <div className="flex gap-2">
        <Button type="submit" loading={saving} disabled={!changed}>
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
        {changed && !saving && (
          <Button variant="ghost" onClick={() => show(user)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

export default function ProfileForm() {
  const [changingEmail, setChangingEmail] = useState(false);
  return (
    <div className="space-y-6">
      <PhotoPicker />
      <DetailsForm onChangeEmail={() => setChangingEmail(true)} />
      {/* Outside the form above: React passes a dialog's submit on to its parents. */}
      {changingEmail && <EmailModal onClose={() => setChangingEmail(false)} />}
    </div>
  );
}
