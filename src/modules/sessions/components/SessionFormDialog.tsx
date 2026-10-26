import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  FormDescription,
  FormProvider,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMutation, useQuery } from "@/hooks/useQuery";
import type { Session } from "@/types/domain";
import { createSession, listPrograms, updateSession } from "../api";
import { isoToLocalInput, localInputToIso } from "../utils";

/** All datetime fields use `<input type="datetime-local">` values (local time). */
const sessionFormSchema = z
  .object({
    program_id: z.string().min(1, "Pick a program"),
    title: z.string().trim().min(2, "Title must be at least 2 characters"),
    venue: z.string().trim(),
    starts_at: z
      .string()
      .min(1, "Start is required")
      .refine((v) => !Number.isNaN(Date.parse(v)), "Start is not a valid date/time"),
    ends_at: z
      .string()
      .min(1, "End is required")
      .refine((v) => !Number.isNaN(Date.parse(v)), "End is not a valid date/time"),
    late_after: z
      .string()
      .refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Late cut-off is not a valid date/time"),
    counts_toward_total: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const start = Date.parse(values.starts_at);
    const end = Date.parse(values.ends_at);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end <= start) {
      ctx.addIssue({ code: "custom", message: "End must be after start", path: ["ends_at"] });
    }
    const late = Date.parse(values.late_after);
    if (values.late_after !== "" && !Number.isNaN(late) && !Number.isNaN(start) && late <= start) {
      ctx.addIssue({ code: "custom", message: "Late cut-off must be after start", path: ["late_after"] });
    }
  });

export type SessionFormValues = z.infer<typeof sessionFormSchema>;

interface SessionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this session; otherwise it creates a new one. */
  session?: Session | null;
  onSaved: () => void;
}

/**
 * Create/edit a session.
 * Adding, removing or un-counting a session recalculates every participant's
 * percentage — the API audits those changes; the form warns about them (AGENTS.md).
 */
export function SessionFormDialog({ open, onOpenChange, session = null, onSaved }: SessionFormDialogProps) {
  const isEdit = session !== null;
  const programsQuery = useQuery(listPrograms, [open]);

  const save = useMutation(async (values: SessionFormValues) => {
    const input = {
      title: values.title,
      venue: values.venue || null,
      starts_at: localInputToIso(values.starts_at),
      ends_at: localInputToIso(values.ends_at),
      late_after: values.late_after ? localInputToIso(values.late_after) : null,
      counts_toward_total: values.counts_toward_total,
    };
    return isEdit
      ? updateSession(session.id, input)
      : createSession({ ...input, program_id: values.program_id });
  });

  const defaults = useMemo<SessionFormValues>(
    () => ({
      program_id: session?.program_id ?? "",
      title: session?.title ?? "",
      venue: session?.venue ?? "",
      starts_at: isoToLocalInput(session?.starts_at),
      ends_at: isoToLocalInput(session?.ends_at),
      late_after: isoToLocalInput(session?.late_after),
      counts_toward_total: session?.counts_toward_total ?? true,
    }),
    [session]
  );

  const form = useForm<SessionFormValues>({
    resolver: zodResolver(sessionFormSchema),
    defaultValues: defaults,
  });
  const { reset } = form;

  useEffect(() => {
    if (open) reset(defaults);
  }, [open, defaults, reset]);

  const counted = useWatch({ control: form.control, name: "counts_toward_total" });
  const countedChanged = counted !== defaults.counts_toward_total;

  const onSubmit = (values: SessionFormValues) => {
    save.run(values).then((result) => {
      if (!result) return;
      toast.success(isEdit ? "Session updated" : "Session added — draft until you open it");
      onOpenChange(false);
      onSaved();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{isEdit ? "Edit session" : "New session"}</DialogTitle>
          <DialogDescription className="text-xs">
            {isEdit
              ? "The program of a session cannot change after creation."
              : "Sessions can be added at any time; percentages recalculate for everyone."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form} formId="session-form">
          <form
            id="session-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-3"
            noValidate
          >
            <FormField
              control={form.control}
              name="program_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="sf-program">Program</FormLabel>
                  {isEdit ? (
                    <FormControl>
                      <Input id="sf-program" value={session?.program_name ?? ""} disabled />
                    </FormControl>
                  ) : (
                    <Select value={typeof field.value === "string" ? field.value : undefined} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger id="sf-program" size="sm" className="w-full">
                          <SelectValue
                            placeholder={programsQuery.loading ? "Loading programs…" : "Select a program"}
                          />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {(programsQuery.data?.items ?? []).map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <FormMessage>{form.formState.errors.program_id?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="sf-title">Title</FormLabel>
                  <FormControl>
                    <Input
                      id="sf-title"
                      placeholder="e.g. Opening Keynote"
                      autoComplete="off"
                      {...field}
                      value={typeof field.value === "string" ? field.value : ""}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.title?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="venue"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="sf-venue">Venue (optional)</FormLabel>
                  <FormControl>
                    <Input
                      id="sf-venue"
                      placeholder="e.g. Main Hall"
                      {...field}
                      value={typeof field.value === "string" ? field.value : ""}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.venue?.message}</FormMessage>
                </FormItem>
              )}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="starts_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="sf-starts">Starts</FormLabel>
                    <FormControl>
                      <Input
                        id="sf-starts"
                        type="datetime-local"
                        {...field}
                        value={typeof field.value === "string" ? field.value : ""}
                      />
                    </FormControl>
                    <FormMessage>{form.formState.errors.starts_at?.message}</FormMessage>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="ends_at"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="sf-ends">Ends</FormLabel>
                    <FormControl>
                      <Input
                        id="sf-ends"
                        type="datetime-local"
                        {...field}
                        value={typeof field.value === "string" ? field.value : ""}
                      />
                    </FormControl>
                    <FormMessage>{form.formState.errors.ends_at?.message}</FormMessage>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="late_after"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="sf-late">Late cut-off (optional)</FormLabel>
                  <FormControl>
                    <Input
                      id="sf-late"
                      type="datetime-local"
                      {...field}
                      value={typeof field.value === "string" ? field.value : ""}
                    />
                  </FormControl>
                  <FormDescription>
                    Scans after this time are marked late (blank = always accept).
                  </FormDescription>
                  <FormMessage>{form.formState.errors.late_after?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="counts_toward_total"
              render={({ field }) => (
                <FormItem className="flex-row items-start gap-2 space-y-0">
                  <FormControl>
                    <Checkbox
                      checked={field.value === true}
                      onCheckedChange={field.onChange}
                      aria-label="Counts toward total"
                    />
                  </FormControl>
                  <div className="flex flex-col gap-0.5">
                    <FormLabel>Counts toward total</FormLabel>
                    {countedChanged && (
                      <p className="text-[11px] text-warning">
                        Changing this recalculates every participant&apos;s percentage (audited).
                      </p>
                    )}
                  </div>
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
              <Button type="submit" size="sm" form="session-form" disabled={save.pending}>
                {save.pending ? "Saving…" : isEdit ? "Save changes" : "Create session"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
