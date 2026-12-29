import { Lock, LogOut, Mail, Pencil, Phone } from 'lucide-react';

interface AccountChangeActionsProps {
  onChangeEmail?: () => void;
  onChangePhone?: () => void;
  onChangePassword?: () => void;
  onLogoutAll?: () => void;
}

export default function AccountChangeActions({
  onChangeEmail,
  onChangePhone,
  onChangePassword,
  onLogoutAll,
}: AccountChangeActionsProps) {
  return (
    <div className="w-full space-y-3">
      <button
        type="button"
        onClick={onChangeEmail}
        className="w-full flex items-center justify-between bg-muted/40 hover:bg-muted/70 p-3 rounded-lg transition-colors"
      >
        <span className="flex items-center gap-2">
          <Mail size={18} /> Change Email
        </span>
        <Pencil className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={onChangePhone}
        className="w-full flex items-center justify-between bg-muted/40 hover:bg-muted/70 p-3 rounded-lg transition-colors"
      >
        <span className="flex items-center gap-2">
          <Phone size={18} /> Change Phone
        </span>
        <Pencil className="w-4 h-4" />
      </button>

      <button
        type="button"
        onClick={onChangePassword}
        className="w-full flex items-center justify-between bg-muted/40 hover:bg-muted/70 p-3 rounded-lg transition-colors"
      >
        <span className="flex items-center gap-2">
          <Lock size={18} /> Change Password
        </span>
        <Pencil className="w-4 h-4" />
      </button>

      {onLogoutAll && (
        <button
          type="button"
          onClick={onLogoutAll}
          className="w-full flex items-center justify-between bg-destructive/10 text-destructive hover:bg-destructive/15 p-3 rounded-lg transition-colors"
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <LogOut size={18} /> Logout from all devices
          </span>
        </button>
      )}
    </div>
  );
}
