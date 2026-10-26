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
import { Textarea } from "@/components/ui/textarea";
import { useMutation } from "@/hooks/useQuery";
import { DEFAULT_ATTENDANCE_THRESHOLD } from "@/modules/attendance/constants";
import type { Program } from "@/types/domain";
import { createProgram, updateProgram } from "../api";

const isoDate = (label: string) =>
  z
    .string()
    .min(1, `${label} is required`)
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a valid date`)
    .refine((v) => !Number.isNaN(Date.parse(v)), `${label} is not a valid date`);

/**
 * Threshold is a per-program SETTING (AGENTS.md): default comes from
 * `DEFAULT_ATTENDANCE_THRESHOLD`, never a hard-coded literal.
 */
const programFormSchema = z
  .object({
    name: z.string().trim().min(2, "Program name must be at least 2 characters"),
    description: z.string().trim(),
    start_date: isoDate("Start date"),
    end_date: isoDate("End date"),
    threshold_percent: z
      .number("Attendance threshold is required")
      .min(1, "Threshold must be at least 1%")
      .max(100, "Threshold must be at most 100%"),
  })
  .refine((values) => values.end_date >= values.start_date, {
    message: "End date must be on or after the start date",
    path: ["end_date"],
  });

export type ProgramFormValues = z.infer<typeof programFormSchema>;

interface ProgramFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this program; otherwise it creates a new one. */
  program?: Program | null;
  onSaved: () => void;
}

export function ProgramFormDialog({ open, onOpenChange, program, onSaved }: ProgramFormDialogProps) {
  const save = useMutation(async (values: ProgramFormValues) => {
    const input = {
      name: values.name,
      description: values.description || undefined,
      start_date: values.start_date,
      end_date: values.end_date,
      threshold_percent: values.threshold_percent,
    };
    return program ? updateProgram(program.id, input) : createProgram(input);
  });

  const form = useForm<ProgramFormValues>({
    resolver: zodResolver(programFormSchema),
    defaultValues: {
      name: "",
      description: "",
      start_date: "",
      end_date: "",
      threshold_percent: DEFAULT_ATTENDANCE_THRESHOLD,
    },
  });
  const { reset } = form;

  useEffect(() => {
    if (!open) return;
    reset({
      name: program?.name ?? "",
      description: program?.description ?? "",
      start_date: program?.start_date.slice(0, 10) ?? "",
      end_date: program?.end_date.slice(0, 10) ?? "",
      threshold_percent: program?.threshold_percent ?? DEFAULT_ATTENDANCE_THRESHOLD,
    });
  }, [open, program, reset]);

  const onSubmit = (values: ProgramFormValues) => {
    save.run(values).then((result) => {
      if (!result) return;
      toast.success(program ? "Program updated" : "Program created");
      onOpenChange(false);
      onSaved();
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">{program ? "Edit program" : "New program"}</DialogTitle>
          <DialogDescription className="text-xs">
            {program
              ? "Update the program details and attendance threshold."
              : "Create a program and set its attendance threshold."}
          </DialogDescription>
        </DialogHeader>
        <FormProvider {...form} formId="program-form">
          <form
            id="program-form"
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex flex-col gap-3"
            noValidate
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="pf-name">Program name</FormLabel>
                  <FormControl>
                    <Input
                      id="pf-name"
                      placeholder="e.g. Leadership Training 2026"
                      autoComplete="off"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.name?.message}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="pf-description">Description (optional)</FormLabel>
                  <FormControl>
                    <Textarea id="pf-description" rows={2} {...field} />
                  </FormControl>
                  <FormMessage>{form.formState.errors.description?.message}</FormMessage>
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="start_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="pf-start-date">Start date</FormLabel>
                    <FormControl>
                      <Input id="pf-start-date" type="date" {...field} />
                    </FormControl>
                    <FormMessage>{form.formState.errors.start_date?.message}</FormMessage>
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="end_date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel htmlFor="pf-end-date">End date</FormLabel>
                    <FormControl>
                      <Input id="pf-end-date" type="date" {...field} />
                    </FormControl>
                    <FormMessage>{form.formState.errors.end_date?.message}</FormMessage>
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="threshold_percent"
              render={({ field }) => (
                <FormItem>
                  <FormLabel htmlFor="pf-threshold">Attendance threshold (%)</FormLabel>
                  <FormControl>
                    <Input
                      id="pf-threshold"
                      type="number"
                      min={1}
                      max={100}
                      step={1}
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(e) =>
                        field.onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
                      }
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormMessage>{form.formState.errors.threshold_percent?.message}</FormMessage>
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
              <Button type="submit" size="sm" form="program-form" disabled={save.pending}>
                {save.pending ? "Saving…" : program ? "Save changes" : "Create program"}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
