import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormProvider,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMutation } from "@/hooks/useQuery";
import type { User } from "@/types/domain";
import { createUser, updateUser } from "../api";
import { ASSIGNABLE_ROLES, type AssignableRole, type UserInput } from "../types";

const userFormSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
  role: z.enum(["admin", "organizer", "scanner", "viewer"], "Role is required"),
});

export type UserFormValues = z.infer<typeof userFormSchema>;

/** The API's role list is wider than what can be assigned here. */
function assignableRole(role: User["role"] | undefined): AssignableRole {
  return role && role !== "participant" ? role : "viewer";
}

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this user; otherwise it creates a new one. */
  user?: User | null;
  onSaved: () => void;
}

export function UserFormDialog({ open, onOpenChange, user, onSaved }: UserFormDialogProps) {
  const save = useMutation(async (values: UserInput) =>
    user ? updateUser(user.id, values) : createUser(values)
  );

  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: { name: "", email: "", role: "viewer" },
  });
  const { reset } = form;

  useEffect(() => {
    if (!open) return;
    reset({
      name: user?.name ?? "",
      email: user?.email ?? "",
      role: assignableRole(user?.role),
    });
  }, [open, user, reset]);

  const onSubmit = (values: UserInput) => {
    save.run(values).then((result) => {
      if (!result) return;
      toast.success(user ? "User updated" : "User created");
      onOpenChange(false);
      onSaved();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{user ? "Edit user" : "New user"}</DialogTitle>
          <DialogDescription className="text-xs">
            {user
              ? "Update the user's name, email or role."
              : "Create a user account and assign a role."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form} formId="user-form">
          <form
            id="user-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-3"
            noValidate
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="uf-name">Name</FormLabel>
                  <FormControl>
                    <Input id="uf-name" placeholder="e.g. Olive Organizer" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage>{form.formState.errors.name?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="uf-email">Email</FormLabel>
                  <FormControl>
                    <Input id="uf-email" type="email" placeholder="name@example.com" {...field} />
                  </FormControl>
                  <FormMessage>{form.formState.errors.email?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="uf-role">Role</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger id="uf-role" size="sm" className="w-full">
                        <SelectValue placeholder="Select a role" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {ASSIGNABLE_ROLES.map((r) => (
                        <SelectItem key={r.value} value={r.value}>
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Permissions come from the role and are enforced by the API.</FormDescription>
                  <FormMessage>{form.formState.errors.role?.message}</FormMessage>
                </FormItem>
              )}
            />
            {save.error && (
              <p role="alert" className="text-xs text-destructive">
                {save.error}
              </p>
            )}
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={save.pending}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" form="user-form" disabled={save.pending}>
                {save.pending ? "Saving…" : user ? "Save changes" : "Create user"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
