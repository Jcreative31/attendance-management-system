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
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  FormProvider,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useMutation } from "@/hooks/useQuery";
import type { Participant } from "@/types/domain";
import { createParticipant, updateParticipant } from "../api";

/** Email must be a real address when provided; phone/organization stay optional. */
const participantFormSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
  phone: z.string().trim(),
  organization: z.string().trim(),
});

export type ParticipantFormValues = z.infer<typeof participantFormSchema>;

interface ParticipantFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this participant; otherwise it creates a new one. */
  participant?: Participant | null;
  /** Optional program to enroll a newly created participant into. */
  programId?: string;
  onSaved: () => void;
}

export function ParticipantFormDialog({
  open,
  onOpenChange,
  participant,
  programId,
  onSaved,
}: ParticipantFormDialogProps) {
  const save = useMutation(async (values: ParticipantFormValues) => {
    const input = {
      full_name: values.full_name,
      email: values.email,
      phone: values.phone || undefined,
      organization: values.organization || undefined,
      // Enroll a brand-new participant into a program when one was supplied.
      program_id: participant ? undefined : programId || undefined,
    };
    return participant ? updateParticipant(participant.id, input) : createParticipant(input);
  });

  const form = useForm<ParticipantFormValues>({
    resolver: zodResolver(participantFormSchema),
    defaultValues: { full_name: "", email: "", phone: "", organization: "" },
  });
  const { reset } = form;

  useEffect(() => {
    if (!open) return;
    reset({
      full_name: participant?.full_name ?? "",
      // The list/detail email may be masked; typing a fresh one overwrites it.
      email: participant?.email ?? "",
      phone: participant?.phone ?? "",
      organization: participant?.organization ?? "",
    });
  }, [open, participant, reset]);

  const onSubmit = (values: ParticipantFormValues) => {
    save.run(values).then((result) => {
      if (!result) return;
      toast.success(participant ? "Participant updated" : "Participant created");
      onOpenChange(false);
      onSaved();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">
            {participant ? "Edit participant" : "New participant"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {participant
              ? "Update the participant's details. Contact values may be masked — retype to replace them."
              : "Add a single participant. Use Import CSV for bulk adds."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form} formId="participant-form">
          <form
            id="participant-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-3"
            noValidate
          >
            <FormField
              control={form.control}
              name="full_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="pt-name">Full name</FormLabel>
                  <FormControl>
                    <Input id="pt-name" placeholder="e.g. Ayaan Rahman" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage>{form.formState.errors.full_name?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="pt-email">Email</FormLabel>
                  <FormControl>
                    <Input id="pt-email" type="email" placeholder="name@example.com" {...field} />
                  </FormControl>
                  <FormMessage>{form.formState.errors.email?.message}</FormMessage>
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="pt-phone">Phone (optional)</FormLabel>
                    <FormControl>
                      <Input id="pt-phone" placeholder="+8801…" {...field} />
                    </FormControl>
                    <FormMessage>{form.formState.errors.phone?.message}</FormMessage>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="organization"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="pt-org">Organization (optional)</FormLabel>
                    <FormControl>
                      <Input id="pt-org" placeholder="e.g. MYC" {...field} />
                    </FormControl>
                    <FormMessage>{form.formState.errors.organization?.message}</FormMessage>
                  </FormItem>
                )}
              />
            </div>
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
              <Button type="submit" size="sm" form="participant-form" disabled={save.pending}>
                {save.pending ? "Saving…" : participant ? "Save changes" : "Create participant"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

