'use client';

import { FormEvent, ReactNode, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessDenied } from '../../components/access-denied';
import { SectionCard } from '../../components/section-card';
import { apiGet, apiPatch, apiPost } from '../../lib/api';
import { formatBirr } from '../../lib/format';
import { canAccessTeam } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { EmployeeRecord, UserRecord } from '../../lib/types';

type EmployeeView = 'alerts' | 'active' | 'frozen' | 'left';
type TeamSection = 'employee-status' | 'register-employees' | 'system-access-create' | 'access-list';
type UserDraft = {
  fullName: string;
  email: string;
  role: 'ADMIN' | 'MANAGER' | 'SALES';
  isActive: boolean;
};

function FieldStack({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium text-ink">
      <span>{label}</span>
      {children}
    </label>
  );
}

function formatStatus(status: EmployeeRecord['status']) {
  if (status === 'ACTIVE') return 'Active';
  if (status === 'FROZEN') return 'Frozen';
  return 'Left';
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : 'Not yet';
}

export default function TeamPage() {
  const searchParams = useSearchParams();
  const { user, loading } = useSession();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [employeeView, setEmployeeView] = useState<EmployeeView>('alerts');
  const [activeSection, setActiveSection] = useState<TeamSection>('employee-status');
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [employeeDrafts, setEmployeeDrafts] = useState<Record<string, { fullName: string; position: string; monthlySalary: string }>>({});
  const [userDrafts, setUserDrafts] = useState<Record<string, UserDraft>>({});

  useEffect(() => {
    if (!canAccessTeam(user?.role)) {
      return;
    }

    apiGet<UserRecord[]>('/auth/users')
      .then((result) => {
        setUsers(result);
        setUserDrafts((current) => {
          const next = { ...current };
          for (const entry of result) {
            next[entry.id] = {
              fullName: current[entry.id]?.fullName ?? entry.fullName,
              email: current[entry.id]?.email ?? entry.email ?? '',
              role: current[entry.id]?.role ?? entry.role,
              isActive: current[entry.id]?.isActive ?? Boolean(entry.isActive),
            };
          }
          return next;
        });
      })
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load users'));
    apiGet<EmployeeRecord[]>('/auth/employees')
      .then((result) => {
        setEmployees(result);
        setEmployeeDrafts((current) => {
          const next = { ...current };
          for (const employee of result) {
            next[employee.id] = {
              fullName: current[employee.id]?.fullName ?? employee.fullName,
              position: current[employee.id]?.position ?? employee.position,
              monthlySalary: current[employee.id]?.monthlySalary ?? String(employee.monthlySalary),
            };
          }
          return next;
        });
      })
      .catch((fetchError) => setError(fetchError instanceof Error ? fetchError.message : 'Unable to load employees'));
  }, [user?.role]);

  useEffect(() => {
    const section = searchParams.get('section') as TeamSection | null;
    const view = searchParams.get('view') as EmployeeView | null;
    const employeeId = searchParams.get('employeeId');

    if (section) {
      setActiveSection(section);
    }
    if (view) {
      setEmployeeView(view);
    }
    if (employeeId) {
      setEditingEmployeeId(employeeId);
    }
  }, [searchParams]);

  useEffect(() => {
    const employeeId = searchParams.get('employeeId');
    if (!employeeId || !employees.length) {
      return;
    }

    const row = document.getElementById(`employee-row-${employeeId}`);
    row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [employees, searchParams]);

  const filteredEmployees = useMemo(() => {
    if (employeeView === 'alerts') {
      return employees.filter((employee) => employee.hasSalaryAlert);
    }
    if (employeeView === 'active') {
      return employees.filter((employee) => employee.status === 'ACTIVE');
    }
    if (employeeView === 'frozen') {
      return employees.filter((employee) => employee.status === 'FROZEN');
    }
    return employees.filter((employee) => employee.status === 'LEFT');
  }, [employeeView, employees]);
  const searchedEmployees = useMemo(() => {
    const query = employeeSearch.trim().toLowerCase();
    if (!query) {
      return filteredEmployees;
    }

    return filteredEmployees.filter((employee) =>
      [employee.fullName, employee.position, employee.status]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [employeeSearch, filteredEmployees]);

  const editingEmployee = useMemo(
    () => employees.find((employee) => employee.id === editingEmployeeId) ?? null,
    [editingEmployeeId, employees],
  );

  const editingUser = useMemo(
    () => users.find((entry) => entry.id === editingUserId) ?? null,
    [editingUserId, users],
  );

  const employeeByUserId = useMemo(
    () =>
      new Map(
        employees
          .filter((employee) => employee.userId)
          .map((employee) => [employee.userId as string, employee]),
      ),
    [employees],
  );
  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    if (!query) {
      return users;
    }

    return users.filter((entry) =>
      [entry.fullName, entry.email, entry.role, employeeByUserId.get(entry.id)?.position, entry.employee?.position]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
    );
  }, [employeeByUserId, userSearch, users]);

  if (!loading && !canAccessTeam(user?.role)) {
    return <AccessDenied message="Only Admin can manage employees and create user access." />;
  }

  async function refreshUsers() {
    const nextUsers = await apiGet<UserRecord[]>('/auth/users');
    setUsers(nextUsers);
    setUserDrafts((current) => {
      const next = { ...current };
      for (const entry of nextUsers) {
        next[entry.id] = {
          fullName: current[entry.id]?.fullName ?? entry.fullName,
          email: current[entry.id]?.email ?? entry.email ?? '',
          role: current[entry.id]?.role ?? entry.role,
          isActive: current[entry.id]?.isActive ?? Boolean(entry.isActive),
        };
      }
      return next;
    });
    return nextUsers;
  }

  async function refreshEmployees() {
    const nextEmployees = await apiGet<EmployeeRecord[]>('/auth/employees');
    setEmployees(nextEmployees);
    setEmployeeDrafts((current) => {
      const next = { ...current };
      for (const employee of nextEmployees) {
        next[employee.id] = {
          fullName: current[employee.id]?.fullName ?? employee.fullName,
          position: current[employee.id]?.position ?? employee.position,
          monthlySalary: current[employee.id]?.monthlySalary ?? String(employee.monthlySalary),
        };
      }
      return next;
    });
    return nextEmployees;
  }

  async function handleUserSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      setError(null);
      setMessage(null);
      await apiPost('/auth/users', {
        email: form.get('email'),
        fullName: form.get('fullName'),
        password: form.get('password'),
        role: form.get('role'),
      });
      setMessage('System user created.');
      await refreshUsers();
      await refreshEmployees();
      formElement.reset();
      setActiveSection('access-list');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to create user');
    }
  }

  async function handleEmployeeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    try {
      setError(null);
      setMessage(null);
      await apiPost('/auth/employees', {
        fullName: form.get('employeeFullName'),
        position: form.get('position'),
        monthlySalary: Number(form.get('monthlySalary')),
      });
      setMessage('Employee registered.');
      await refreshEmployees();
      setActiveSection('employee-status');
      setEmployeeView('active');
      formElement.reset();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to register employee');
    }
  }

  async function saveEmployee() {
    if (!editingEmployee) {
      return;
    }

    const draft = employeeDrafts[editingEmployee.id];

    try {
      setError(null);
      setMessage(null);
      await apiPatch(`/auth/employees/${editingEmployee.id}`, {
        fullName: draft.fullName,
        position: draft.position,
        monthlySalary: Number(draft.monthlySalary),
      });
      setMessage('Employee details updated.');
      setEditingEmployeeId(null);
      await refreshEmployees();
      await refreshUsers();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update employee');
    }
  }

  async function saveUser() {
    if (!editingUser) {
      return;
    }

    const draft = userDrafts[editingUser.id];

    try {
      setError(null);
      setMessage(null);
      await apiPatch(`/auth/users/${editingUser.id}`, {
        fullName: draft.fullName,
        email: draft.email,
        role: draft.role,
        isActive: draft.isActive,
      });
      setMessage('System access updated.');
      setEditingUserId(null);
      await refreshUsers();
      await refreshEmployees();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update user');
    }
  }

  async function changeStatus(employee: EmployeeRecord, status: EmployeeRecord['status']) {
    try {
      setError(null);
      setMessage(null);
      const nextEmployees = await apiPatch<EmployeeRecord[]>(`/auth/employees/${employee.id}/status`, { status });
      setEmployees(nextEmployees);
      await refreshUsers();
      setEmployeeView(status === 'ACTIVE' ? 'active' : status === 'FROZEN' ? 'frozen' : 'left');
      const updated = nextEmployees.find((item) => item.id === employee.id);
      setMessage(
        updated
          ? `${updated.fullName} is now ${formatStatus(updated.status).toLowerCase()}. Due salary: ${formatBirr(updated.unpaidSalaryAmount)}.`
          : 'Employee status updated.',
      );
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update employee status');
    }
  }

  const sectionTabs: Array<{ key: TeamSection; label: string }> = [
    { key: 'employee-status', label: 'Employee status' },
    { key: 'register-employees', label: 'Register employees' },
    { key: 'system-access-create', label: 'Create system access' },
    { key: 'access-list', label: 'Access list' },
  ];

  const employeeViewButtons: Array<{ key: EmployeeView; label: string }> = [
    { key: 'alerts', label: 'Salary alerts' },
    { key: 'active', label: 'Active staff' },
    { key: 'frozen', label: 'Frozen staff' },
    { key: 'left', label: 'Left staff' },
  ];

  return (
    <div className="space-y-6">
      {message ? <p className="rounded-2xl bg-white/80 px-4 py-3 text-sm text-ink shadow-card">{message}</p> : null}
      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-card">{error}</p> : null}

      <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {sectionTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSection(tab.key)}
              className={`shrink-0 rounded-2xl px-4 py-3 text-left font-semibold shadow-card transition ${
                activeSection === tab.key ? 'bg-forest text-white' : 'bg-white text-ink hover:bg-stone-100'
              } min-w-0 text-[10px] sm:text-xs lg:text-sm`}
            >
              {tab.label}
            </button>
          ))}
      </div>

      {activeSection === 'employee-status' ? (
        <SectionCard title="Employee Status and Salary" kicker="Track active, frozen, left, and unpaid salary">
          <div className="mb-4 grid grid-cols-4 gap-2 sm:gap-3">
              {employeeViewButtons.map((view) => (
                <button
                  key={view.key}
                  type="button"
                  onClick={() => setEmployeeView(view.key)}
                  className={`shrink-0 rounded-2xl px-4 py-3 text-left font-semibold transition ${
                    employeeView === view.key ? 'bg-forest text-white shadow-sm' : 'bg-stone-100 text-ink hover:bg-stone-200'
                  } min-w-0 text-[10px] sm:text-xs lg:text-sm`}
                >
                  {view.label}
                </button>
              ))}
          </div>

          <div className="mb-4">
            <label className="grid gap-2 text-sm font-medium text-ink">
              <span>Search employee records</span>
              <input
                value={employeeSearch}
                onChange={(event) => setEmployeeSearch(event.target.value)}
                placeholder="Find by name, position, or status"
                className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
              />
            </label>
          </div>

          {searchedEmployees.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {searchedEmployees.map((employee) => (
                <article
                  key={employee.id}
                  id={`employee-row-${employee.id}`}
                  className={`rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5 ${editingEmployeeId === employee.id ? 'border-orange-300 bg-orange-50/70' : ''}`}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-ink">{employee.fullName}</h3>
                      <p className="mt-1 text-sm text-slate-600">{employee.position}</p>
                      <p className="mt-1 text-xs text-slate-500">Started {formatDate(employee.hiredAt)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingEmployeeId(employee.id)}
                      className="w-full rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white sm:w-auto"
                    >
                      Update
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Status</p>
                      <p className="mt-2 text-sm text-ink">{formatStatus(employee.status)}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Login access</p>
                      <p className="mt-2 text-sm text-ink">{employee.userId ? 'Has system access' : 'No login access'}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Monthly salary</p>
                      <p className="mt-2 text-sm text-ink">{formatBirr(employee.monthlySalary)}</p>
                    </div>
                    <div className="rounded-2xl bg-white px-4 py-3">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Last salary paid</p>
                      <p className="mt-2 text-sm text-ink">{formatDate(employee.lastSalaryPaidAt)}</p>
                      <p className="text-xs text-slate-500">{formatBirr(employee.lastSalaryPaidAmount)}</p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Due salary</p>
                    <p className={`mt-2 text-sm font-semibold ${employee.unpaidSalaryAmount > 0 ? 'text-rose-700' : 'text-ink'}`}>
                      {formatBirr(employee.unpaidSalaryAmount)}
                    </p>
                    <p className="text-xs text-slate-500">{employee.unpaidSalaryMonths} month(s)</p>
                  </div>

                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Status action</p>
                    <div className="flex flex-wrap gap-2">
                      {employee.status !== 'ACTIVE' ? (
                        <button type="button" onClick={() => changeStatus(employee, 'ACTIVE')} className="rounded-full border border-stone-200 px-3 py-2 text-xs font-semibold text-ink">
                          Active
                        </button>
                      ) : null}
                      {employee.status !== 'FROZEN' ? (
                        <button type="button" onClick={() => changeStatus(employee, 'FROZEN')} className="rounded-full border border-stone-200 px-3 py-2 text-xs font-semibold text-ink">
                          Freeze
                        </button>
                      ) : null}
                      {employee.status !== 'LEFT' ? (
                        <button type="button" onClick={() => changeStatus(employee, 'LEFT')} className="rounded-full border border-stone-200 px-3 py-2 text-xs font-semibold text-ink">
                          Left
                        </button>
                      ) : null}
                    </div>
                    {(employee.status === 'FROZEN' || employee.status === 'LEFT') && employee.unpaidSalaryAmount > 0 ? (
                      <p className="mt-2 text-xs font-medium text-rose-700">Company due: {formatBirr(employee.unpaidSalaryAmount)}</p>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {employeeSearch.trim()
                ? 'No employee record matches this search.'
                : employeeView === 'alerts'
                ? 'No unpaid salary alerts right now.'
                : employeeView === 'active'
                  ? 'No active employees found.'
                  : employeeView === 'frozen'
                    ? 'No frozen employees found.'
                    : 'No left employees found.'}
            </p>
          )}
        </SectionCard>
      ) : null}

      {activeSection === 'register-employees' ? (
        <SectionCard title="Register Employees" kicker="Admin only">
          <form className="grid min-w-0 gap-4" onSubmit={handleEmployeeSubmit}>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <FieldStack label="Employee name">
                <input name="employeeFullName" placeholder="Employee name" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
              </FieldStack>
              <FieldStack label="Position">
                <input name="position" placeholder="Position" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
              </FieldStack>
            </div>
            <FieldStack label="Monthly salary (Birr)">
              <input name="monthlySalary" type="number" min="0" placeholder="Monthly salary" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
            </FieldStack>
            <button className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white sm:w-auto">Save employee</button>
          </form>
        </SectionCard>
      ) : null}

      {activeSection === 'system-access-create' ? (
        <SectionCard title="Create System Access" kicker="Managers and sales">
          <form className="grid min-w-0 gap-4" onSubmit={handleUserSubmit}>
            <FieldStack label="Full name">
              <input name="fullName" placeholder="Full name" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
            </FieldStack>
            <FieldStack label="Email">
              <input name="email" type="email" placeholder="Email" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
            </FieldStack>
            <FieldStack label="Temporary password">
              <input name="password" type="password" placeholder="Temporary password" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3" />
            </FieldStack>
            <FieldStack label="Role">
              <select name="role" defaultValue="MANAGER" className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3">
                <option value="MANAGER">Manager</option>
                <option value="SALES">Sales</option>
              </select>
            </FieldStack>
            <button className="w-full rounded-full bg-forest px-6 py-3 text-sm font-semibold text-white sm:w-auto">Create user</button>
          </form>
        </SectionCard>
      ) : null}

      {activeSection === 'access-list' ? (
        <SectionCard title="System Access List" kicker="Current login users">
          <div className="mb-4">
            <label className="grid gap-2 text-sm font-medium text-ink">
              <span>Search system access</span>
              <input
                value={userSearch}
                onChange={(event) => setUserSearch(event.target.value)}
                placeholder="Find by name, email, role, or position"
                className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
              />
            </label>
          </div>
          {filteredUsers.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {filteredUsers.map((item) => {
                const linkedEmployee = employeeByUserId.get(item.id);

                return (
                  <article key={item.id} className={`rounded-3xl border border-stone-200 bg-stone-50 p-4 sm:p-5 ${editingUserId === item.id ? 'border-orange-300 bg-orange-50/70' : ''}`}>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-ink">{item.fullName}</h3>
                        <p className="mt-1 break-words text-sm text-slate-600">{item.email ?? 'No email shown'}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingUserId(item.id)}
                        className="w-full rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white sm:w-auto"
                      >
                        Update
                      </button>
                    </div>

                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl bg-white px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Role</p>
                        <p className="mt-2 text-sm text-ink">{item.role}</p>
                      </div>
                      <div className="rounded-2xl bg-white px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Position</p>
                        <p className="mt-2 text-sm text-ink">{linkedEmployee?.position ?? item.employee?.position ?? 'No employee link'}</p>
                      </div>
                      <div className="rounded-2xl bg-white px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Login status</p>
                        <p className="mt-2 text-sm text-ink">{item.isActive ? 'Active' : 'Inactive'}</p>
                      </div>
                      <div className="rounded-2xl bg-white px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Due salary</p>
                        <p className={`mt-2 text-sm font-semibold ${linkedEmployee?.unpaidSalaryAmount ? 'text-rose-700' : 'text-ink'}`}>
                          {linkedEmployee ? formatBirr(linkedEmployee.unpaidSalaryAmount) : formatBirr(0)}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              {userSearch.trim() ? 'No system user matches this search.' : 'No system users found yet.'}
            </p>
          )}
        </SectionCard>
      ) : null}

      {editingEmployee ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-5 shadow-card sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest/70">Update employee</p>
            <h2 className="mt-2 text-xl font-semibold text-ink">{editingEmployee.fullName}</h2>
            <p className="mt-1 text-sm text-slate-600">{editingEmployee.position}</p>

            <div className="mt-4 grid gap-3 rounded-2xl bg-stone-50 px-4 py-4 text-sm text-slate-700 sm:grid-cols-2">
              <p>Status: {formatStatus(editingEmployee.status)}</p>
              <p>Due salary: {formatBirr(editingEmployee.unpaidSalaryAmount)}</p>
            </div>

            <div className="mt-4 grid gap-4">
              <FieldStack label="Employee name">
                <input
                  value={employeeDrafts[editingEmployee.id]?.fullName ?? editingEmployee.fullName}
                  onChange={(event) =>
                    setEmployeeDrafts((current) => ({
                      ...current,
                      [editingEmployee.id]: {
                        ...(current[editingEmployee.id] ?? {
                          fullName: editingEmployee.fullName,
                          position: editingEmployee.position,
                          monthlySalary: String(editingEmployee.monthlySalary),
                        }),
                        fullName: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </FieldStack>
              <FieldStack label="Position">
                <input
                  value={employeeDrafts[editingEmployee.id]?.position ?? editingEmployee.position}
                  onChange={(event) =>
                    setEmployeeDrafts((current) => ({
                      ...current,
                      [editingEmployee.id]: {
                        ...(current[editingEmployee.id] ?? {
                          fullName: editingEmployee.fullName,
                          position: editingEmployee.position,
                          monthlySalary: String(editingEmployee.monthlySalary),
                        }),
                        position: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </FieldStack>
              <FieldStack label="Monthly salary (Birr)">
                <input
                  type="number"
                  min="0"
                  value={employeeDrafts[editingEmployee.id]?.monthlySalary ?? String(editingEmployee.monthlySalary)}
                  onChange={(event) =>
                    setEmployeeDrafts((current) => ({
                      ...current,
                      [editingEmployee.id]: {
                        ...(current[editingEmployee.id] ?? {
                          fullName: editingEmployee.fullName,
                          position: editingEmployee.position,
                          monthlySalary: String(editingEmployee.monthlySalary),
                        }),
                        monthlySalary: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </FieldStack>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => saveEmployee()} className="rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white">
                Save details
              </button>
              <button type="button" onClick={() => setEditingEmployeeId(null)} className="rounded-full border border-stone-200 px-5 py-3 text-sm font-semibold text-ink">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {editingUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-lg rounded-[28px] bg-white p-5 shadow-card sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-forest/70">Update system access</p>
            <h2 className="mt-2 text-xl font-semibold text-ink">{editingUser.fullName}</h2>
            <p className="mt-1 text-sm text-slate-600">{editingUser.email}</p>

            <div className="mt-4 grid gap-3 rounded-2xl bg-stone-50 px-4 py-4 text-sm text-slate-700 sm:grid-cols-2">
              <p>Role: {editingUser.role}</p>
              <p>Status: {editingUser.isActive ? 'Active login' : 'Inactive login'}</p>
            </div>

            <div className="mt-4 grid gap-4">
              <FieldStack label="Full name">
                <input
                  value={userDrafts[editingUser.id]?.fullName ?? editingUser.fullName}
                  onChange={(event) =>
                    setUserDrafts((current) => ({
                      ...current,
                      [editingUser.id]: {
                        ...(current[editingUser.id] ?? {
                          fullName: editingUser.fullName,
                          email: editingUser.email ?? '',
                          role: editingUser.role,
                          isActive: Boolean(editingUser.isActive),
                        }),
                        fullName: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </FieldStack>
              <FieldStack label="Email">
                <input
                  type="email"
                  value={userDrafts[editingUser.id]?.email ?? editingUser.email ?? ''}
                  onChange={(event) =>
                    setUserDrafts((current) => ({
                      ...current,
                      [editingUser.id]: {
                        ...(current[editingUser.id] ?? {
                          fullName: editingUser.fullName,
                          email: editingUser.email ?? '',
                          role: editingUser.role,
                          isActive: Boolean(editingUser.isActive),
                        }),
                        email: event.target.value,
                      },
                    }))
                  }
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3"
                />
              </FieldStack>
              <FieldStack label="Role">
                <select
                  value={userDrafts[editingUser.id]?.role ?? editingUser.role}
                  onChange={(event) =>
                    setUserDrafts((current) => ({
                      ...current,
                      [editingUser.id]: {
                        ...(current[editingUser.id] ?? {
                          fullName: editingUser.fullName,
                          email: editingUser.email ?? '',
                          role: editingUser.role,
                          isActive: Boolean(editingUser.isActive),
                        }),
                        role: event.target.value as UserDraft['role'],
                      },
                    }))
                  }
                  disabled={editingUser.role === 'ADMIN'}
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="MANAGER">Manager</option>
                  <option value="SALES">Sales</option>
                </select>
              </FieldStack>
              <FieldStack label="Login status">
                <select
                  value={(userDrafts[editingUser.id]?.isActive ?? Boolean(editingUser.isActive)) ? 'ACTIVE' : 'INACTIVE'}
                  onChange={(event) =>
                    setUserDrafts((current) => ({
                      ...current,
                      [editingUser.id]: {
                        ...(current[editingUser.id] ?? {
                          fullName: editingUser.fullName,
                          email: editingUser.email ?? '',
                          role: editingUser.role,
                          isActive: Boolean(editingUser.isActive),
                        }),
                        isActive: event.target.value === 'ACTIVE',
                      },
                    }))
                  }
                  disabled={editingUser.role === 'ADMIN'}
                  className="w-full min-w-0 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </FieldStack>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => saveUser()} className="rounded-full bg-forest px-5 py-3 text-sm font-semibold text-white">
                Save access
              </button>
              <button type="button" onClick={() => setEditingUserId(null)} className="rounded-full border border-stone-200 px-5 py-3 text-sm font-semibold text-ink">
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
