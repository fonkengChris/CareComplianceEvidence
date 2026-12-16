import { ROLES, type Role, type User } from '@care/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Badge } from '../components/ui/badge';
import { Button, buttonVariants } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { toErrorMessage } from '../lib/errors';
import { deleteUser, fetchUsers } from '../lib/users';

type StatusFilter = 'all' | 'active' | 'inactive';

/** Case-insensitive name/email match plus role and status filters (client-side: the list is small). */
export function filterUsers(
  users: User[],
  { search, role, status }: { search: string; role: Role | 'all'; status: StatusFilter },
): User[] {
  const q = search.trim().toLowerCase();
  return users.filter(
    (u) =>
      (q === '' || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) &&
      (role === 'all' || u.role === role) &&
      (status === 'all' || (status === 'active') === u.active),
  );
}

/**
 * Manager users-management list: a table of every account with its role and status,
 * plus a link to add a new user and a delete button (confirmed first). The server refuses
 * to delete your own account or anyone on the audit trail — those can only be deactivated.
 * MANAGER-only (route-guarded + server-enforced). This is the manager/table pattern, not
 * the mobile-card staff pattern. A search box (name/email) plus role and status filters
 * narrow the table on the client.
 */
export default function UsersPage() {
  const { user: me } = useAuth();
  const { data, isLoading, isError } = useQuery({ queryKey: ['users'], queryFn: fetchUsers });
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const visible = useMemo(
    () => (data ? filterUsers(data, { search, role, status }) : []),
    [data, search, role, status],
  );
  const filtering = search.trim() !== '' || role !== 'all' || status !== 'all';
  const remove = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  function confirmDelete(user: User) {
    if (
      window.confirm(
        `Permanently delete ${user.name}'s account? This cannot be undone. Users who have recorded changes can only be deactivated.`,
      )
    ) {
      remove.mutate(user.id);
    }
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            Staff, manager and auditor accounts with access to the tracker.
          </p>
        </div>
        <Link to="/users/new" className={buttonVariants()}>
          <Plus className="size-4" />
          Add new user
        </Link>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search users"
            placeholder="Search name or email"
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => setRole(e.target.value as Role | 'all')}
          >
            <option value="all">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value as StatusFilter)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
        {filtering && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setSearch('');
              setRole('all');
              setStatus('all');
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {isLoading && (
        <p role="status" className="text-muted-foreground">
          Loading…
        </p>
      )}
      {isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          Could not load users.
        </p>
      )}
      {remove.isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {toErrorMessage(remove.error, 'Could not delete the user.')}
        </p>
      )}

      {data && visible.length === 0 && (
        <Card>
          <CardContent className="p-10 text-center text-muted-foreground">
            {data.length === 0 ? 'No users found.' : 'No users match these filters.'}
          </CardContent>
        </Card>
      )}

      {visible.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((u) => (
                  <UserRow
                    key={u.id}
                    user={u}
                    isSelf={u.id === me?.id}
                    onDelete={confirmDelete}
                    deleting={remove.isPending && remove.variables === u.id}
                  />
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

function UserRow({
  user,
  isSelf,
  onDelete,
  deleting,
}: {
  user: User;
  isSelf: boolean;
  onDelete: (user: User) => void;
  deleting: boolean;
}) {
  return (
    <TableRow>
      <TableCell className="font-medium">{user.name}</TableCell>
      <TableCell className="text-muted-foreground">{user.email}</TableCell>
      <TableCell>
        <Badge variant="outline">{user.role}</Badge>
      </TableCell>
      <TableCell>
        {user.active ? (
          <Badge variant="success">Active</Badge>
        ) : (
          <Badge variant="secondary">Inactive</Badge>
        )}
      </TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-2">
          <Link
            to={`/users/${user.id}/edit`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Edit
          </Link>
          {/* No delete on your own row — the server refuses it too. */}
          {!isSelf && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              aria-label={`Delete ${user.name}`}
              disabled={deleting}
              onClick={() => onDelete(user)}
            >
              <Trash2 />
              Delete
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
