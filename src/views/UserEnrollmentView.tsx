import React, { useRef, useState } from 'react';
import {
  UserPlus,
  Trash2,
  Search,
  Upload,
  FileCheck2,
  Edit3,
  Lock,
  Check,
  X,
} from 'lucide-react';
import {
  ConsentStatus,
  EnrolledUser,
  EnvironmentType,
  OperatorSession,
  SystemSettings,
} from '../types/identra';
import {
  createEnrolledUser,
  deleteEnrolledUser,
  fileToBase64,
  updateEnrolledUser,
} from '../services/visionApi';

interface UserEnrollmentViewProps {
  settings: SystemSettings;
  session: OperatorSession | null;
  users: EnrolledUser[];
  onRefreshUsers: () => Promise<void>;
  onRefreshAuditLogs: () => Promise<void>;
}

const PERMISSION_OPTIONS: Record<EnvironmentType, string[]> = {
  college: ['campus-labs', 'library-gates', 'attendance-kiosk', 'exam-hall'],
  office: ['north-lobby', 'server-floor-3', 'rd-wing', 'office-attendance'],
  hospital: ['cardiology-icu', 'triage-bay', 'pharmacy-vault', 'sterile-corridor', 'shift-terminal'],
  security: ['reception-turnstile-b', 'escorted-conference', 'visitor-kiosk'],
};

export const UserEnrollmentView: React.FC<UserEnrollmentViewProps> = ({
  settings,
  session,
  users,
  onRefreshUsers,
  onRefreshAuditLogs,
}) => {
  const [userId, setUserId] = useState('');
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('Northbridge Institute of Technology');
  const [department, setDepartment] = useState('');
  const [category, setCategory] = useState<EnrolledUser['category']>('Student');
  const [environment, setEnvironment] = useState<EnvironmentType>('college');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'campus-labs',
    'attendance-kiosk',
  ]);
  const [explicitConsent, setExplicitConsent] = useState(false);

  const [refImageBase64, setRefImageBase64] = useState<string | undefined>(undefined);
  const [refMimeType, setRefMimeType] = useState<string | undefined>(undefined);
  const [refFileName, setRefFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<EnvironmentType | 'all'>('all');
  const [editingUser, setEditingUser] = useState<EnrolledUser | null>(null);
  const [editDepartment, setEditDepartment] = useState('');
  const [editOrganization, setEditOrganization] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleEnvChange = (nextEnv: EnvironmentType) => {
    setEnvironment(nextEnv);
    setSelectedPermissions(PERMISSION_OPTIONS[nextEnv].slice(0, 2));
    if (nextEnv === 'college') setCategory('Student');
    if (nextEnv === 'office') setCategory('Employee');
    if (nextEnv === 'hospital') setCategory('Clinical Staff');
    if (nextEnv === 'security') setCategory('Authorized Visitor');
  };

  const togglePermission = (perm: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { base64, mimeType } = await fileToBase64(file);
      setRefImageBase64(base64);
      setRefMimeType(mimeType);
      setRefFileName(file.name);
      setFormError(null);
    } catch {
      setFormError('Could not read reference portrait.');
    }
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!session?.token) {
      setFormError('Operator session token is required. Select an active role in Settings.');
      return;
    }
    if (!userId.trim() || !name.trim() || !organization.trim() || !department.trim()) {
      setFormError('User ID, Full Name, Organization, and Department are required.');
      return;
    }
    if (settings.requireExplicitConsent && !explicitConsent) {
      setFormError('Explicit biometric consent is required before generating a protected template.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createEnrolledUser(settings, session.token, {
        userId: userId.trim(),
        name: name.trim(),
        organization: organization.trim(),
        department: department.trim(),
        category,
        environment,
        consentStatus: explicitConsent ? 'CONSENTED' : 'PENDING',
        accessPermissions: selectedPermissions,
        referenceImageBase64: explicitConsent ? refImageBase64 : undefined,
        referenceMimeType: explicitConsent ? refMimeType : undefined,
      });

      await onRefreshUsers();
      await onRefreshAuditLogs();

      setFormSuccess(
        `Enrolled ${created.name} (${created.userId}). Encrypted template vault status: ${
          created.hasTemplate ? created.templateId : 'Pending capture'
        }.`
      );
      setUserId('');
      setName('');
      setDepartment('');
      setExplicitConsent(false);
      setRefImageBase64(undefined);
      setRefMimeType(undefined);
      setRefFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Enrollment failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConsentChange = async (user: EnrolledUser, nextConsent: ConsentStatus) => {
    if (!session?.token) return;
    setFormError(null);
    try {
      await updateEnrolledUser(settings, session.token, user.id, {
        consentStatus: nextConsent,
      });
      await onRefreshUsers();
      await onRefreshAuditLogs();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to update consent.');
    }
  };

  const handleSaveEdit = async () => {
    if (!editingUser || !session?.token) return;
    try {
      await updateEnrolledUser(settings, session.token, editingUser.id, {
        department: editDepartment,
        organization: editOrganization,
      });
      setEditingUser(null);
      await onRefreshUsers();
      await onRefreshAuditLogs();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!session?.token) return;
    try {
      await deleteEnrolledUser(settings, session.token, id);
      setConfirmDeleteId(null);
      await onRefreshUsers();
      await onRefreshAuditLogs();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Deletion failed.');
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchesEnv = envFilter === 'all' || u.environment === envFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.userId.toLowerCase().includes(q) ||
      u.organization.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q);
    return matchesEnv && matchesQ;
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 px-5 py-3.5 bg-[#EAF4FF] border border-[#C7E0FA] rounded-xl text-xs text-[#263445]">
        <Lock className="w-4 h-4 text-[#142B49] shrink-0" />
        <span>
          <strong className="text-[#142B49]">Protected Template Storage:</strong> Reference captures are encrypted into AES-256-GCM server templates. Raw face images and biometric embeddings are never exposed in API responses or browser storage.
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Enrollment Form */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] p-5 h-fit">
          <div className="flex items-center gap-2 pb-3.5 border-b border-[#E2E8F0]">
            <UserPlus className="w-4 h-4 text-[#16A6A1]" />
            <h2 className="text-sm font-semibold text-[#142B49] font-display">
              Enroll Consenting User
            </h2>
          </div>

          <form onSubmit={handleEnrollSubmit} className="mt-4 space-y-3 text-xs">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
                {formError}
              </div>
            )}
            {formSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-800">
                {formSuccess}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#263445] mb-1">User ID</label>
                <input
                  type="text"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="MED-4501"
                  className="w-full px-3 py-2 font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#263445] mb-1">Environment</label>
                <select
                  value={environment}
                  onChange={(e) => handleEnvChange(e.target.value as EnvironmentType)}
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
                >
                  <option value="college">College</option>
                  <option value="office">Office</option>
                  <option value="hospital">Hospital</option>
                  <option value="security">Security</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#263445] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Kavita Rao"
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
              />
            </div>

            <div>
              <label className="block font-medium text-[#263445] mb-1">Organization</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#263445] mb-1">Department</label>
                <input
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Radiology"
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#263445] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EnrolledUser['category'])}
                  className="w-full px-3 py-2 bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
                >
                  <option value="Student">Student</option>
                  <option value="Employee">Employee</option>
                  <option value="Clinical Staff">Clinical Staff</option>
                  <option value="Authorized Visitor">Authorized Visitor</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#263445] mb-1.5">
                Access Permissions
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {PERMISSION_OPTIONS[environment].map((perm) => (
                  <label
                    key={perm}
                    className="flex items-center gap-2 p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md cursor-pointer text-[11px] text-[#263445]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPermissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                      className="accent-[#16A6A1]"
                    />
                    <span className="truncate">{perm}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#263445] mb-1">
                Capture / Upload for Encrypted Template Generation
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 text-[#263445] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-dashed border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#16A6A1]" />
                {refFileName || 'Select Reference Portrait'}
              </button>
            </div>

            <label className="flex items-start gap-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={explicitConsent}
                onChange={(e) => setExplicitConsent(e.target.checked)}
                className="mt-0.5 accent-[#16A6A1]"
              />
              <span className="text-[11px] text-[#4A5B6E] leading-relaxed">
                Individual explicitly consented to encrypted biometric template enrollment and understands consent withdrawal rights.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 font-semibold text-white bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Encrypting & Enrolling...' : 'Enroll Protected Record'}
            </button>
          </form>
        </div>

        {/* Registry Table */}
        <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-xl shadow-[0_1px_3px_rgba(20,43,73,0.06)] overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-sm font-semibold text-[#142B49] font-display">
                Enrolled Identity & Consent Vault Registry
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {users.length} records · Templates stored exclusively server-side (
                {users.filter((u) => u.hasTemplate).length} active)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ID, name, org..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#16A6A1]"
                />
              </div>
              <select
                value={envFilter}
                onChange={(e) => setEnvFilter(e.target.value as EnvironmentType | 'all')}
                className="px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#263445] focus:outline-none focus:border-[#16A6A1]"
              >
                <option value="all">All Environments</option>
                <option value="college">College</option>
                <option value="office">Office</option>
                <option value="hospital">Hospital</option>
                <option value="security">Security</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#4A5B6E] bg-[#F8FAFC]">
                  <th className="py-3 px-4">Identity</th>
                  <th className="py-3 px-4">Org & Department</th>
                  <th className="py-3 px-4">Consent</th>
                  <th className="py-3 px-4">Encrypted Vault</th>
                  <th className="py-3 px-4 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {filteredUsers.map((user) => {
                  const isEditing = editingUser?.id === user.id;
                  return (
                    <tr key={user.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#142B49]">{user.name}</div>
                        <div className="text-[11px] font-mono text-[#64748B]">
                          {user.userId} · {user.category} ({user.environment})
                        </div>
                        <div className="text-[10px] font-mono text-[#64748B] mt-0.5 tabular-nums">
                          Enrolled {user.enrolledDate}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={editOrganization}
                              onChange={(e) => setEditOrganization(e.target.value)}
                              className="w-full px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded text-[#263445]"
                            />
                            <input
                              type="text"
                              value={editDepartment}
                              onChange={(e) => setEditDepartment(e.target.value)}
                              className="w-full px-2 py-1 text-xs bg-white border border-[#CBD5E1] rounded text-[#263445]"
                            />
                          </div>
                        ) : (
                          <>
                            <div className="text-[#263445] font-medium">{user.organization}</div>
                            <div className="text-[11px] text-[#64748B]">{user.department}</div>
                            {user.accessPermissions.length > 0 && (
                              <div className="text-[10px] font-mono text-[#64748B] mt-0.5">
                                Perms: {user.accessPermissions.join(', ')}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={
                            user.consentStatus === 'CONSENTED'
                              ? 'text-emerald-700 font-semibold inline-flex items-center gap-1'
                              : user.consentStatus === 'PENDING'
                              ? 'text-amber-700 font-semibold'
                              : 'text-rose-700 font-semibold'
                          }
                        >
                          {user.consentStatus === 'CONSENTED' && (
                            <FileCheck2 className="w-3.5 h-3.5" />
                          )}
                          {user.consentStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                        {user.hasTemplate && user.templateId ? (
                          <div>
                            <div className="text-[#0F766E] font-medium">{user.templateId}</div>
                            <div className="text-[10px] text-[#64748B]">
                              {user.templateEncryption}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#64748B]">No active template</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={handleSaveEdit}
                                className="p-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded cursor-pointer"
                                title="Save changes"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingUser(null)}
                                className="p-1.5 text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded cursor-pointer"
                                title="Cancel"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingUser(user);
                                setEditDepartment(user.department);
                                setEditOrganization(user.organization);
                              }}
                              className="p-1.5 text-[#4A5B6E] hover:text-[#142B49] bg-[#F8FAFC] hover:bg-[#EAF4FF] border border-[#E2E8F0] rounded cursor-pointer"
                              title="Edit user information"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {user.consentStatus !== 'CONSENTED' ? (
                            <button
                              type="button"
                              onClick={() => handleConsentChange(user, 'CONSENTED')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded cursor-pointer"
                            >
                              Consent
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleConsentChange(user, 'WITHDRAWN')}
                              className="px-2.5 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded cursor-pointer"
                              title="Withdraw consent and wipe encrypted template"
                            >
                              Withdraw
                            </button>
                          )}

                          {confirmDeleteId === user.id ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(user.id)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(user.id)}
                              className="p-1.5 text-[#4A5B6E] hover:text-rose-700 bg-[#F8FAFC] hover:bg-rose-50 border border-[#E2E8F0] rounded cursor-pointer"
                              title="Delete user and purge biometric template"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-xs text-[#64748B]">
                      No user records match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
