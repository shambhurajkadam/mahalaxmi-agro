import React, { useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  MailCheck,
  MessageSquare,
  Package,
  ShieldCheck,
  Sprout,
  Users,
  XCircle,
} from 'lucide-react';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import { auth, googleAuthProvider } from '../lib/firebase';
import type {
  AppNotification,
  AuditLog,
  Category,
  CropAlert,
  OverviewMetrics,
  PreLoginCheckResult,
  Product,
  ShopGalleryItem,
  StaffMember,
  StaffPermissions,
} from '../types';
import { apiRequest } from '../utils/api';
import {
  PortalAlertsPanel,
  PortalChatInboxPanel,
  PortalGalleryPanel,
  PortalSettingsAndAuditPanel,
  PortalStaffPermissionsPanel,
} from './PortalCommsAndAdmin';
import {
  PortalFarmersPanel,
  PortalInventoryPanel,
} from './PortalInventoryAndFarmers';
import { SafeImage } from './SafeImage';

interface PortalViewProps {
  categories: Category[];
  products: Product[];
  alerts: CropAlert[];
  team: StaffMember[];
  gallery: ShopGalleryItem[];
  settings: Record<string, string>;
  gps?: GpsLocationState;
  onRefreshStorefront: () => Promise<void>;
}

type PortalTab =
  | 'overview'
  | 'inventory'
  | 'farmers'
  | 'chat'
  | 'alerts'
  | 'gallery'
  | 'staff'
  | 'settings';

export const PortalView: React.FC<PortalViewProps> = ({
  categories,
  products,
  alerts,
  team,
  gallery,
  settings,
  gps,
  onRefreshStorefront,
}) => {
  const [firebaseToken, setFirebaseToken] = useState<string | null>(null);
  const [passwordToken, setPasswordToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<StaffMember | null>(null);
  const [authError, setAuthError] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  // Direct ID + Password sign-in form state
  const [loginIdInput, setLoginIdInput] = useState('');
  const [loginPasswordInput, setLoginPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Pre-login check state
  const [checkIdentifier, setCheckIdentifier] = useState('');
  const [checkingLogin, setCheckingLogin] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [checkResult, setCheckResult] = useState<PreLoginCheckResult | null>(null);

  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staffNotifications, setStaffNotifications] = useState<AppNotification[]>([]);
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [previewStaffId, setPreviewStaffId] = useState<number | null>(null);
  const [allStaffForPreview, setAllStaffForPreview] = useState<StaffMember[]>([]);

  const effectiveToken = firebaseToken || passwordToken;

  useEffect(() => {
    const unsub = onIdTokenChanged(auth, async (user) => {
      if (!user) {
        setFirebaseToken(null);
        setAuthReady(true);
        return;
      }
      try {
        const token = await user.getIdToken();
        setFirebaseToken(token);
      } catch {
        setFirebaseToken(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!effectiveToken) {
      setProfile(null);
      setMetrics(null);
      setAllStaffForPreview([]);
      return;
    }
    let cancelled = false;
    apiRequest<{ profile: StaffMember }>('/api/portal/me', {
      idToken: effectiveToken,
    })
      .then((me) => {
        if (cancelled) return;
        setProfile(me.profile);
        setAuthError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setProfile(null);
        if (passwordToken && !firebaseToken) {
          setPasswordToken(null);
        }
        setAuthError(
          err instanceof Error ? err.message : 'Unable to verify staff authorization.'
        );
      });
    return () => {
      cancelled = true;
    };
  }, [effectiveToken]);

  const loadOverview = async (token: string) => {
    try {
      const data = await apiRequest<{
        metrics: OverviewMetrics;
        auditLogs: AuditLog[];
        notifications: AppNotification[];
      }>('/api/portal/overview', { idToken: token });
      setMetrics(data.metrics);
      setAuditLogs(data.auditLogs);
      setStaffNotifications(data.notifications);
    } catch {
      // Ignore transient errors
    }
  };

  useEffect(() => {
    if (!effectiveToken || !profile) return;
    loadOverview(effectiveToken);
    if (profile.role === 'owner') {
      apiRequest<StaffMember[]>('/api/portal/staff', { idToken: effectiveToken })
        .then(setAllStaffForPreview)
        .catch(() => {});
    }
  }, [effectiveToken, profile?.id, profile?.role]);

  const handleCheckLoginInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckError('');
    setCheckResult(null);
    const trimmed = checkIdentifier.trim().toLowerCase();
    if (!trimmed) {
      setCheckError('Enter your Login ID or Google email to check portal login status.');
      return;
    }
    setCheckingLogin(true);
    try {
      const result = await apiRequest<PreLoginCheckResult>('/api/portal/check-login', {
        method: 'POST',
        body: JSON.stringify({ identifier: trimmed }),
      });
      setCheckResult(result);
    } catch (err) {
      setCheckError(
        err instanceof Error ? err.message : 'Unable to verify login information.'
      );
    } finally {
      setCheckingLogin(false);
    }
  };

  const handlePasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const cleanId = loginIdInput.trim().toLowerCase();
    if (!cleanId || !loginPasswordInput) {
      setAuthError('Enter both Login ID and password to sign in.');
      return;
    }
    setSigningIn(true);
    try {
      const res = await apiRequest<{ token: string; profile: StaffMember }>(
        '/api/portal/login',
        {
          method: 'POST',
          body: JSON.stringify({
            loginId: cleanId,
            password: loginPasswordInput,
          }),
        }
      );
      setPasswordToken(res.token);
      setProfile(res.profile);
      setLoginPasswordInput('');
      setAuthError('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid Login ID or password.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignIn = async (hintEmail?: string) => {
    setSigningIn(true);
    setAuthError('');
    try {
      if (hintEmail) {
        const hintedProvider = new GoogleAuthProvider();
        hintedProvider.setCustomParameters({
          prompt: 'select_account',
          login_hint: hintEmail,
        });
        await signInWithPopup(auth, hintedProvider);
      } else {
        await signInWithPopup(auth, googleAuthProvider);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setPasswordToken(null);
    setProfile(null);
    setMetrics(null);
    setAllStaffForPreview([]);
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    setFirebaseToken(null);
    setPreviewStaffId(null);
    setCheckResult(null);
  };

  const handleAvailabilityChange = async (availability: StaffMember['availability']) => {
    if (!effectiveToken || !profile) return;
    const updated = await apiRequest<StaffMember>('/api/portal/availability', {
      method: 'PATCH',
      idToken: effectiveToken,
      body: JSON.stringify({ availability }),
    });
    setProfile((prev) => (prev ? { ...prev, availability: updated.availability } : prev));
    await onRefreshStorefront();
  };

  if (!authReady) {
    return (
      <div className="py-16 text-center text-sm text-[#525E55] dark:text-[#A5B5AA]">
        Checking portal session...
      </div>
    );
  }

  if (!effectiveToken || !profile) {
    return (
      <div className="py-10 sm:py-14 max-w-xl mx-auto pb-24 space-y-5">
        <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-lg bg-[#EEF2ED] dark:bg-[#18221C] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
                Owner &amp; Staff Secure Portal
              </h1>
              <p className="text-sm text-[#525E55] dark:text-[#A5B5AA] mt-1">
                Sign in with the Login ID &amp; password created by the Shop Owner, or use an
                authorized Google account.
              </p>
            </div>
          </div>

          {authError && (
            <div className="rounded-lg border border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] p-3.5 text-xs text-[#991B1B] dark:text-[#FCA5A5] space-y-2">
              <p>{authError}</p>
              {effectiveToken && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="underline font-semibold cursor-pointer"
                >
                  Sign out and try a different account
                </button>
              )}
            </div>
          )}

          {/* Direct Staff / Owner Login ID & Password Form */}
          <form onSubmit={handlePasswordSignIn} className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#525E55] dark:text-[#A5B5AA]">
              <KeyRound className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
              <span>Sign In With Login ID &amp; Password</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="portal-login-id"
                  className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1"
                >
                  Login ID *
                </label>
                <input
                  id="portal-login-id"
                  type="text"
                  autoComplete="username"
                  required
                  value={loginIdInput}
                  onChange={(e) => setLoginIdInput(e.target.value)}
                  placeholder="your Login ID"
                  className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3.5 text-sm font-mono text-[#18201B] dark:text-[#F1F5F2] placeholder:font-sans placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
                />
              </div>

              <div>
                <label
                  htmlFor="portal-login-password"
                  className="block text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] mb-1"
                >
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="portal-login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={loginPasswordInput}
                    onChange={(e) => setLoginPasswordInput(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] pl-3.5 pr-10 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] p-1 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={signingIn}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-3 text-sm font-semibold text-white hover:bg-[#154A2E] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{signingIn ? 'Signing in...' : 'Sign in with ID & Password'}</span>
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E4E6E0] dark:border-[#243329]" />
            <span className="shrink-0 px-3 text-[11px] font-medium uppercase tracking-wider text-[#707D73] dark:text-[#8E9F94]">
              or
            </span>
            <div className="flex-grow border-t border-[#E4E6E0] dark:border-[#243329]" />
          </div>

          <button
            type="button"
            disabled={signingIn}
            onClick={() => handleGoogleSignIn()}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-5 py-2.5 text-sm font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#F3F8F4] dark:hover:bg-[#18221C] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          {/* Pre-Sign-In Login Information Checker */}
          <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 sm:p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <MailCheck className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  Check Login Information Before Signing In
                </h2>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-0.5">
                  Enter your Login ID or Google email to confirm account status, role (Owner or
                  Staff), enabled sign-in methods, and module access.
                </p>
              </div>
            </div>

            <form onSubmit={handleCheckLoginInfo} className="flex flex-col sm:flex-row gap-2.5">
              <label htmlFor="portal-check-identifier" className="sr-only">
                Login ID or Google Email Address
              </label>
              <input
                id="portal-check-identifier"
                type="text"
                required
                value={checkIdentifier}
                onChange={(e) => setCheckIdentifier(e.target.value)}
                placeholder="Enter Login ID or Google email"
                className="flex-1 min-h-[42px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder:text-[#707D73] dark:placeholder:text-[#7A8C80] focus:outline-none focus:border-[#1B5E3A] dark:focus:border-[#4ADE80]"
              />
              <button
                type="submit"
                disabled={checkingLogin}
                className="min-h-[42px] rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {checkingLogin ? 'Checking...' : 'Check Login Info'}
              </button>
            </form>

            {checkError && (
              <div className="rounded-lg border border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] p-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                {checkError}
              </div>
            )}

            {checkResult && (
              <div
                className={`rounded-lg border p-4 space-y-3 ${
                  checkResult.eligible
                    ? 'border-[#B7D6C2] dark:border-[#2C543B] bg-[#F3F8F4] dark:bg-[#16271D]'
                    : checkResult.status === 'suspended'
                    ? 'border-[#E7C89C] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12]'
                    : 'border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {checkResult.eligible ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0 mt-0.5" />
                    ) : (
                      <XCircle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          checkResult.status === 'suspended'
                            ? 'text-[#B45309] dark:text-[#FBBF24]'
                            : 'text-[#B91C1C] dark:text-[#F87171]'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#18201B] dark:text-[#F1F5F2]">
                        {checkResult.status === 'active'
                          ? 'Authorized Account (Active)'
                          : checkResult.status === 'suspended'
                          ? 'Account Suspended'
                          : 'Not Registered in Roster'}
                      </p>
                      <p className="text-xs text-[#354039] dark:text-[#D5DFD8] font-mono break-all mt-0.5">
                        {checkResult.loginId ? `ID: ${checkResult.loginId}` : ''}
                        {checkResult.loginId && checkResult.email ? ' · ' : ''}
                        {checkResult.email || (!checkResult.loginId ? checkResult.identifier : '')}
                      </p>
                    </div>
                  </div>
                  {checkResult.role && (
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#1B5E3A] dark:text-[#4ADE80] shrink-0">
                      {checkResult.role}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
                  {checkResult.message}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-black/10 dark:border-white/10 text-xs">
                  <div>
                    <span className="text-[#525E55] dark:text-[#A5B5AA]">Sign-In Method:</span>{' '}
                    <span className="font-medium text-[#18201B] dark:text-[#F1F5F2]">
                      {checkResult.authProvider}
                    </span>
                  </div>
                  {checkResult.fullName && (
                    <div>
                      <span className="text-[#525E55] dark:text-[#A5B5AA]">Profile:</span>{' '}
                      <span className="font-medium text-[#18201B] dark:text-[#F1F5F2]">
                        {checkResult.fullName}
                        {checkResult.specialty ? ` (${checkResult.specialty})` : ''}
                      </span>
                    </div>
                  )}
                  {checkResult.modules.length > 0 && (
                    <div className="sm:col-span-2">
                      <span className="text-[#525E55] dark:text-[#A5B5AA]">Authorized Modules:</span>{' '}
                      <span className="font-medium text-[#18201B] dark:text-[#F1F5F2]">
                        {checkResult.modules.join(' · ')}
                      </span>
                    </div>
                  )}
                </div>

                {checkResult.eligible && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    {checkResult.hasPasswordLogin && checkResult.loginId && (
                      <button
                        type="button"
                        onClick={() => {
                          setLoginIdInput(checkResult.loginId || '');
                          document.getElementById('portal-login-password')?.focus();
                        }}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Use ID: {checkResult.loginId}</span>
                      </button>
                    )}
                    {checkResult.hasGoogleLogin && checkResult.email && (
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => handleGoogleSignIn(checkResult.email || undefined)}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#1B5E3A] hover:text-white dark:hover:bg-[#1B5E3A] dark:hover:text-white disabled:opacity-60 transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Continue with Google</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="border-t border-[#E4E6E0] dark:border-[#243329] pt-4 space-y-1.5 text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
            <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2]">Portal Sign-In Requirements</p>
            <p>
              · Staff and Co-Owners can sign in with a Login ID &amp; Password created by the Shop
              Owner, or with an authorized Google account.
            </p>
            <p>
              · Farmer registration records, stock controls, and business analytics remain
              protected and hidden from the public storefront.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Support Owner previewing a Staff member's restricted dashboard
  const previewStaff =
    profile.role === 'owner' && previewStaffId
      ? allStaffForPreview.find((s) => s.id === previewStaffId) || null
      : null;

  const effectiveRole = previewStaff ? 'staff' : profile.role;
  const effectivePerms: StaffPermissions =
    previewStaff?.permissions ||
    profile.permissions || {
      canAddProducts: false,
      canEditProducts: false,
      canDeleteProducts: false,
      canChangeStock: false,
      canRegisterFarmers: false,
      canManageFarmers: false,
      canManageAlerts: false,
      canManageChat: false,
      canUploadPhotos: false,
    };

  const canInventory =
    effectiveRole === 'owner' ||
    effectivePerms.canAddProducts ||
    effectivePerms.canEditProducts ||
    effectivePerms.canDeleteProducts ||
    effectivePerms.canChangeStock;

  const canFarmers =
    effectiveRole === 'owner' ||
    effectivePerms.canRegisterFarmers ||
    effectivePerms.canManageFarmers;

  const canChat = effectiveRole === 'owner' || effectivePerms.canManageChat;
  const canAlerts = effectiveRole === 'owner' || effectivePerms.canManageAlerts;
  const canGallery = effectiveRole === 'owner' || effectivePerms.canUploadPhotos;
  const isOwnerMode = effectiveRole === 'owner';

  const tabs: Array<{ id: PortalTab; label: string; allowed: boolean }> = [
    { id: 'overview', label: 'Overview', allowed: true },
    { id: 'inventory', label: 'Products & Stock', allowed: canInventory },
    { id: 'farmers', label: 'Farmers', allowed: canFarmers },
    { id: 'chat', label: 'Customer Chat', allowed: canChat },
    { id: 'alerts', label: 'Crop Alerts', allowed: canAlerts },
    { id: 'gallery', label: 'Photos', allowed: canGallery },
    { id: 'staff', label: 'Staff & Permissions', allowed: isOwnerMode },
    { id: 'settings', label: 'Reports & Settings', allowed: isOwnerMode },
  ];

  const visibleTabs = tabs.filter((t) => t.allowed);
  const currentTab = visibleTabs.some((t) => t.id === activeTab) ? activeTab : 'overview';

  return (
    <div className="py-8 space-y-6 pb-24 md:pb-16">
      {/* Portal Top Header */}
      <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full overflow-hidden bg-[#EEF2ED] dark:bg-[#18221C] border border-[#E4E6E0] dark:border-[#243329] shrink-0">
            <SafeImage src={profile.photoUrl} alt={profile.fullName} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">{profile.fullName}</h1>
              <span className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] capitalize">
                · {profile.role} Dashboard
              </span>
            </div>
            <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
              {[
                profile.loginId ? `ID: ${profile.loginId}` : null,
                profile.email || null,
                profile.specialty,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {profile.role === 'owner' && allStaffForPreview.length > 0 && (
            <select
              value={previewStaffId || ''}
              onChange={(e) => {
                setPreviewStaffId(e.target.value ? Number(e.target.value) : null);
                setActiveTab('overview');
              }}
              className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-3 text-xs text-[#18201B] dark:text-[#F1F5F2]"
              aria-label="Preview staff dashboard permissions"
            >
              <option value="">View Mode: Owner (Full Access)</option>
              {allStaffForPreview
                .filter((s) => s.role !== 'owner')
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    Preview Staff View: {s.fullName} ({s.specialty})
                  </option>
                ))}
            </select>
          )}

          <select
            value={profile.availability}
            onChange={(e) =>
              handleAvailabilityChange(e.target.value as StaffMember['availability'])
            }
            className="min-h-[40px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#18221C] px-3 text-xs text-[#18201B] dark:text-[#F1F5F2]"
            aria-label="Your chat availability"
          >
            <option value="available">Status: Available</option>
            <option value="busy">Status: Busy</option>
            <option value="offline">Status: Offline</option>
          </select>

          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] px-3.5 py-2 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Permission-Gated Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E4E6E0] dark:border-[#243329]">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              currentTab === t.id
                ? 'bg-[#18201B] dark:bg-[#1B5E3A] text-white'
                : 'bg-[#EEF2ED] dark:bg-[#18221C] text-[#354039] dark:text-[#D5DFD8] hover:bg-[#E2E8E0] dark:hover:bg-[#1E2C23]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {currentTab === 'overview' && (
        <div className="space-y-8">
          {previewStaff && (
            <div className="rounded-lg border border-[#EADBC8] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] px-4 py-3 text-xs text-[#92400E] dark:text-[#FBBF24]">
              Previewing Staff Dashboard as <strong>{previewStaff.fullName}</strong> (
              {previewStaff.specialty}). Only features granted in Staff &amp; Permissions are
              displayed above.
            </div>
          )}

          {/* 9 Business Overview KPI Cards */}
          {metrics ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Total Products</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {metrics.totalProducts}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Available Products</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80]">
                  {metrics.availableProducts}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Low Stock</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#B45309] dark:text-[#FBBF24]">
                  {metrics.lowStockProducts}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Out of Stock</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#B91C1C] dark:text-[#F87171]">
                  {metrics.outOfStockProducts}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Total Farmers</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {metrics.totalFarmers}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Today&apos;s Chats</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {metrics.todaysChats}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Unanswered Chats</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#B45309] dark:text-[#FBBF24]">
                  {metrics.unansweredChats}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Active Alerts</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#1B5E3A] dark:text-[#4ADE80]">
                  {metrics.activeAlerts}
                </p>
              </div>
              <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-4 space-y-1">
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">Total Staff</p>
                <p className="text-2xl font-mono tabular-nums font-bold text-[#18201B] dark:text-[#F1F5F2]">
                  {metrics.totalStaff}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-6 text-sm text-[#525E55] dark:text-[#A5B5AA]">
              Loading business metrics...
            </div>
          )}

          {/* Quick Action Shortcuts (Permission-filtered) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {canInventory && (
              <button
                type="button"
                onClick={() => setActiveTab('inventory')}
                className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
              >
                <Package className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Manage Stock &amp; Catalog</p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  Update quantities, pricing, and out-of-stock flags.
                </p>
              </button>
            )}
            {canFarmers && (
              <button
                type="button"
                onClick={() => setActiveTab('farmers')}
                className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
              >
                <Sprout className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Farmer Registry</p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  Register farmers and search crops by village or date.
                </p>
              </button>
            )}
            {canChat && (
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
              >
                <MessageSquare className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Respond to Chats</p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  Inspect crop photos and answer product enquiries.
                </p>
              </button>
            )}
            {canAlerts && (
              <button
                type="button"
                onClick={() => setActiveTab('alerts')}
                className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
              >
                <AlertTriangle className="w-5 h-5 text-[#B45309] dark:text-[#FBBF24]" />
                <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Publish Crop Alert</p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                  Warn villages about pests, disease, or spray weather.
                </p>
              </button>
            )}
            {isOwnerMode && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('staff')}
                  className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
                >
                  <Users className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Staff &amp; Permissions</p>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    Authorize Google accounts and toggle staff capabilities.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="text-left rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 hover:border-[#1B5E3A] dark:hover:border-[#4ADE80] transition-colors cursor-pointer space-y-2"
                >
                  <BarChart3 className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  <p className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2]">Reports &amp; Settings</p>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                    Review audit logs and update shop contact details.
                  </p>
                </button>
              </>
            )}
          </div>

          {/* Internal Staff Notifications */}
          {staffNotifications.length > 0 && (
            <div className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] p-5 space-y-3">
              <h2 className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                Recent Operational Notices
              </h2>
              <div className="divide-y divide-[#E4E6E0] dark:divide-[#243329]">
                {staffNotifications.slice(0, 5).map((n) => (
                  <div key={n.id} className="py-2.5">
                    <p className="text-sm font-semibold text-[#18201B] dark:text-[#F1F5F2]">{n.title}</p>
                    <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] mt-0.5">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {currentTab === 'inventory' && canInventory && (
        <PortalInventoryPanel
          idToken={effectiveToken}
          categories={categories}
          products={products}
          permissions={
            isOwnerMode
              ? {
                  canAddProducts: true,
                  canEditProducts: true,
                  canDeleteProducts: true,
                  canChangeStock: true,
                  canRegisterFarmers: true,
                  canManageFarmers: true,
                  canManageAlerts: true,
                  canManageChat: true,
                  canUploadPhotos: true,
                }
              : effectivePerms
          }
          onRefreshStorefront={async () => {
            await onRefreshStorefront();
            await loadOverview(effectiveToken);
          }}
        />
      )}

      {currentTab === 'farmers' && canFarmers && (
        <PortalFarmersPanel
          idToken={effectiveToken}
          gps={gps}
          permissions={
            isOwnerMode
              ? {
                  canAddProducts: true,
                  canEditProducts: true,
                  canDeleteProducts: true,
                  canChangeStock: true,
                  canRegisterFarmers: true,
                  canManageFarmers: true,
                  canManageAlerts: true,
                  canManageChat: true,
                  canUploadPhotos: true,
                }
              : effectivePerms
          }
          onRefreshOverview={() => loadOverview(effectiveToken)}
        />
      )}

      {currentTab === 'chat' && canChat && (
        <PortalChatInboxPanel
          idToken={effectiveToken}
          products={products}
          onRefreshOverview={() => loadOverview(effectiveToken)}
        />
      )}

      {currentTab === 'alerts' && canAlerts && (
        <PortalAlertsPanel
          idToken={effectiveToken}
          alerts={alerts}
          canUploadPhotos={isOwnerMode || effectivePerms.canUploadPhotos}
          onRefreshStorefront={async () => {
            await onRefreshStorefront();
            await loadOverview(effectiveToken);
          }}
        />
      )}

      {currentTab === 'gallery' && canGallery && (
        <PortalGalleryPanel
          idToken={effectiveToken}
          gallery={gallery}
          isOwner={isOwnerMode}
          onRefreshStorefront={onRefreshStorefront}
        />
      )}

      {currentTab === 'staff' && isOwnerMode && (
        <PortalStaffPermissionsPanel
          idToken={effectiveToken}
          currentProfileId={profile.id}
          onRefreshStorefront={async () => {
            await onRefreshStorefront();
            await loadOverview(effectiveToken);
            apiRequest<StaffMember[]>('/api/portal/staff', { idToken: effectiveToken })
              .then(setAllStaffForPreview)
              .catch(() => {});
          }}
        />
      )}

      {currentTab === 'settings' && isOwnerMode && (
        <PortalSettingsAndAuditPanel
          idToken={effectiveToken}
          settings={settings}
          auditLogs={auditLogs}
          onRefreshStorefront={onRefreshStorefront}
        />
      )}
    </div>
  );
};
