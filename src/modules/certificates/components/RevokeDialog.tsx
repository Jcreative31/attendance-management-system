import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormProvider,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";

/** Revocation needs a reason (min 5 chars) — it is stored in the audit log. */
const revokeSchema = z.object({
  reason: z.string().trim().min(5, "Reason must be at least 5 characters"),
});

type RevokeValues = z.infer<typeof revokeSchema>;

interface RevokeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Name of the certificate holder — shown in the confirmation copy. */
  participantName: string;
  loading?: boolean;
  onConfirm: (reason: string) => void;
}

/** Confirmation with a required reason: the confirm button stays disabled while the reason is empty. */
export function RevokeDialog({
  open,
  onOpenChange,
  participantName,
  loading = false,
  onConfirm,
}: RevokeDialogProps) {
  const form = useForm<RevokeValues>({
    resolver: zodResolver(revokeSchema),
    defaultValues: { reason: "" },
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset({ reason: "" });
  }, [open, reset]);

  const reason = useWatch({ control: form.control, name: "reason" }) ?? "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Revoke this certificate?</DialogTitle>
          <DialogDescription className="text-xs">
            The code for {participantName} stops resolving on the public verify page. A reason is
            required and stored in the audit log.
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form} formId="revoke-reason">
          <form
            id="revoke-reason"
            onSubmit={form.handleSubmit((values) => onConfirm(values.reason))}
            className="flex flex-col gap-3"
            noValidate
          >
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="revoke-reason-input">Reason</FormLabel>
                  <FormControl>
                    <Input
                      id="revoke-reason-input"
                      placeholder="e.g. issued while the program was still open"
                      autoComplete="off"
                      {...field}
                      value={typeof field.value === "string" ? field.value : ""}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.reason?.message}</FormMessage>
                </FormItem>
              )}
            />
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                form="revoke-reason"
                variant="destructive"
                size="sm"
                disabled={loading || reason.trim().length === 0}
              >
                {loading ? "Revoking…" : "Revoke certificate"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
