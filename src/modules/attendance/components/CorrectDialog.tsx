import { useState } from "react";
import { useForm, useFormState } from "react-hook-form";
import type { FieldValues, UseFormReturn } from "react-hook-form";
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
import { FormControl, FormField, FormItem, FormLabel, FormMessage, FormProvider } from "@/components/ui/form";
import { Textarea } from "@/components/ui/textarea";
import type { AttendanceRecord } from "@/types/domain";
import { correctAttendance } from "../api";

/** Corrections are audited server-side; the reason is mandatory (min 5 chars). */
const schema = z.object({
  reason: z.string().trim().min(5, "Give a reason of at least 5 characters."),
});
type CorrectFormValues = z.infer<typeof schema>;

interface CorrectDialogProps {
  record: AttendanceRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful correction so the list can refetch. */
  onDone: () => void;
}

export function CorrectDialog({ record, open, onOpenChange, onDone }: CorrectDialogProps) {
  const [saving, setSaving] = useState(false);
  const form = useForm<CorrectFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });
  // Reactive error access — this FormMessage wrapper renders children only.
  const { errors } = useFormState({ control: form.control });

  async function submit(values: CorrectFormValues) {
    setSaving(true);
    try {
      await correctAttendance(record.id, values.reason);
      toast.success("Attendance corrected");
      form.reset();
      onOpenChange(false);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save the correction");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Correct attendance</DialogTitle>
          <DialogDescription className="text-xs">
            {record.participant_name} — {record.session_title}. The correction is audited with your name.
          </DialogDescription>
        </DialogHeader>
        {/*
          The shared FormProvider's prop type infers its generics from the
          constraint (`UseFormReturn<FieldValues, any, FieldValues>`), so our
          narrower instance needs an explicit widening here.
        */}
        <FormProvider formId="correct-attendance" {...(form as unknown as UseFormReturn<FieldValues>)}>
          <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-3">
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="e.g. QR scanner failed, verified on the paper list"
                      aria-label="Correction reason"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage>{errors.reason?.message}</FormMessage>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save correction"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
