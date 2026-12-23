'use client';

import { MoreVertical, Plus, LoaderCircle, Trash2, Pencil, KeyRound, UserPlus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OgeemoIcon, OgeemoInfoIcon as Info } from "@/components/icons/ogeemo-icons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useState, useEffect, useCallback } from "react";
import { AddUserDialog } from "./add-user-dialog";
import { ChangePasswordDialog } from "./change-password-dialog";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/hooks/use-toast";
import { getUsers, deleteUserProfile, type UserProfile } from '@/core/user-profile-service';
import { getOrganizationsByIds } from '@/core/organization-service';
import { format } from "date-fns";
import { addWorker, updateWorker } from '@/services/payroll-service';
import { getContacts } from '@/services/contact-service';

export function UserListView() {
  const [isAddUserDialogOpen, setIsAddUserDialogOpen] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orgNamesById, setOrgNamesById] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const { user } = useAuth();
  const { toast } = useToast();

  const [userToEdit, setUserToEdit] = useState<UserProfile | null>(null);
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [userForPasswordChange, setUserForPasswordChange] = useState<UserProfile | null>(null);

  const loadUsers = useCallback(async () => {
    if (!user) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const fetchedUsers = await getUsers();
      setUsers(fetchedUsers);
      const orgIds = fetchedUsers.map((u) => u.orgId).filter((id): id is string => !!id);
      setOrgNamesById(await getOrganizationsByIds(orgIds));
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed to load users', description: e.message });
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleEdit = (user: UserProfile) => {
    setUserToEdit(user);
    setIsAddUserDialogOpen(true);
  };

  // One-onboarding model (people-model.md): connect an existing login to a
  // Worker record so the person becomes assignable in the Activity Manager.
  const handleAddToWorkers = async (profile: UserProfile) => {
    try {
      const email = (profile.email || '').trim().toLowerCase();
      if (!email) {
        toast({ variant: 'destructive', title: 'No email', description: 'This user has no email address to link an Employee record.' });
        return;
      }
      const contacts = await getContacts();
      const existing = contacts.find((c) => c.email && c.email.toLowerCase() === email);
      if (existing?.workerType) {
        toast({ title: 'Already an Employee', description: `${existing.name} is already in the Employees list.` });
        return;
      }
      if (existing) {
        await updateWorker(existing.id, { workerType: 'employee' });
      } else {
        await addWorker({
          name: profile.displayName || email,
          email: profile.email,
          employeeNumber: profile.employeeNumber || '',
          workerType: 'employee',
          payType: 'salary',
          payRate: 0,
          userId: user?.uid || profile.id,
          folderId: '',
        });
      }
      toast({ title: 'Added to Employees', description: `${profile.displayName || email} can now be assigned work in the Activity Manager.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Failed to add worker', description: error.message });
    }
  };

  const handleDelete = (user: UserProfile) => {
    setUserToDelete(user);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      await deleteUserProfile(userToDelete.id);
      toast({ title: "User profile deleted" });
      loadUsers();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Delete Failed', description: error.message });
    } finally {
      setUserToDelete(null);
    }
  };

  const handleChangePassword = (user: UserProfile) => {
    setUserForPasswordChange(user);
    setIsChangePasswordOpen(true);
  };

  return (
    <>
      <div className="space-y-6 p-4 sm:p-6">
        <header className="flex items-start justify-between gap-4 text-left">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border bg-white p-1.5 shadow-xs">
              <OgeemoIcon name="user-manager" className="h-9 w-9" framed={false} />
            </div>
            <div>
              <h1 className="text-3xl font-bold font-headline text-primary">User Manager</h1>
              <p className="text-muted-foreground">Manage the accounts and permissions for your team.</p>
            </div>
          </div>
          <Button asChild variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Open user manager instructions">
            <Link href="/learn/guides/user-manager">
              <Info className="h-4 w-4" />
            </Link>
          </Button>
        </header>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center">
                Authenticated Users
                <Link href="/learn/guides/user-manager">
                  <Info className="h-4 w-4 ml-2 text-muted-foreground hover:text-primary transition-colors" />
                </Link>
              </CardTitle>
              <CardDescription>
                Review and manage all user profile nodes.
              </CardDescription>
            </div>
            <Button onClick={() => { setUserToEdit(null); setIsAddUserDialogOpen(true); }}>
              <Plus className="mr-2 h-4 w-4" /> Add User
            </Button>
          </CardHeader>
          <CardContent>
            <div className="border rounded-md">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead>User ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Access Level</TableHead>
                    <TableHead>Sidebar Access</TableHead>
                    <TableHead className="hidden md:table-cell">Created at</TableHead>
                    <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={7} className="h-24 text-center"><LoaderCircle className="mx-auto h-6 w-6 animate-spin text-primary" /></TableCell></TableRow>
                  ) : users.length > 0 ? (
                    users.map((userProfile) => (
                      <TableRow key={userProfile.id}>
                        <TableCell className="font-mono text-[10px] uppercase tracking-tighter text-muted-foreground">{userProfile.employeeNumber || userProfile.id.slice(0, 8)}</TableCell>
                        <TableCell className="font-medium">{userProfile.displayName}</TableCell>
                        <TableCell>{userProfile.email}</TableCell>
                        <TableCell className="text-muted-foreground">{userProfile.orgId ? (orgNamesById[userProfile.orgId] || userProfile.orgId) : 'Unassigned'}</TableCell>
                        <TableCell><Badge variant="outline" className="capitalize">{userProfile.accessLevel || 'none'}</Badge></TableCell>
                        <TableCell className="text-muted-foreground text-xs uppercase tracking-wide">
                          {userProfile.sidebarAccess?.mode === 'allowlist' ? 'Allowlist' : userProfile.sidebarAccess?.mode === 'blocklist' ? 'Blocklist' : 'Inherit'}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">{userProfile.createdAt ? format(new Date(userProfile.createdAt.toDate()), 'PP') : 'N/A'}</TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost"><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              <DropdownMenuItem onSelect={() => handleEdit(userProfile)}><Pencil className="mr-2 h-4 w-4" /> Edit Profile</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => handleChangePassword(userProfile)}><KeyRound className="mr-2 h-4 w-4" /> Change Password</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => handleAddToWorkers(userProfile)}><UserPlus className="mr-2 h-4 w-4" /> Add to Employees</DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => handleDelete(userProfile)} className="text-destructive"><Trash2 className="mr-2 h-4 w-4" /> Delete Profile</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow><TableCell colSpan={7} className="h-24 text-center text-muted-foreground italic">No users found.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>

      <AddUserDialog isOpen={isAddUserDialogOpen} onOpenChange={(open) => { setIsAddUserDialogOpen(open); if (!open) setUserToEdit(null); }} onUserAdded={loadUsers} userToEdit={userToEdit} />
      <ChangePasswordDialog isOpen={isChangePasswordOpen} onOpenChange={setIsChangePasswordOpen} user={userForPasswordChange} onPasswordChanged={loadUsers} />
      <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will delete the user's profile record. It will not delete their authenticated login account.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleConfirmDelete} className="bg-destructive hover:bg-destructive/90">Delete Profile</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    </>
  );
}
