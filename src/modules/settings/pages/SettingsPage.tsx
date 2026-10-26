import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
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
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import { useMutation, useQuery } from "@/hooks/useQuery";
import { getSettings, updateSettings } from "../api";

const settingsSchema = z.object({
  default_threshold_percent: z
    .number("Threshold is required")
    .int("Threshold must be a whole number")
    .min(1, "Threshold must be at least 1%")
    .max(100, "Threshold must be at most 100%"),
  qr_rotation_seconds: z
    .number("QR rotation is required")
    .int("QR rotation must be a whole number")
    .min(30, "QR rotation must be at least 30 seconds")
    .max(300, "QR rotation must be at most 300 seconds"),
  qr_grace_seconds: z
    .number("Grace period is required")
    .int("Grace period must be a whole number")
    .min(0, "Grace period cannot be negative")
    .max(120, "Grace period must be at most 120 seconds"),
  late_rule: z.enum(["cut_off", "always_accept"], "Late rule is required"),
  certificate_template: z.string().trim().min(1, "Certificate template is required"),
});

type SettingsFormValues = z.infer<typeof settingsSchema>;

const LATE_RULE_OPTIONS = [
  { value: "cut_off", label: "Reject scans after the cut-off" },
  { value: "always_accept", label: "Accept late scans, flag as late" },
] as const;

export function SettingsPage() {
  const { can } = usePermission();
  const editable = can("settings:update");

  const query = useQuery(() => getSettings(), []);
  const save = useMutation((values: SettingsFormValues) => updateSettings(values));

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      default_threshold_percent: 95,
      qr_rotation_seconds: 60,
      qr_grace_seconds: 0,
      late_rule: "cut_off",
      certificate_template: "",
    },
  });
  const { reset } = form;

  useEffect(() => {
    if (query.data) reset(query.data);
  }, [query.data, reset]);

  const onSubmit = (values: SettingsFormValues) => {
    save.run(values).then((result) => {
      if (!result) return;
      toast.success("Settings saved");
      reset(values);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Settings"
        icon={Settings}
        description="Global defaults for attendance thresholds, QR codes and certificates."
      />

      {query.loading && <Skeleton className="h-64 w-full max-w-2xl" />}
      {!query.loading && query.error && <p className="text-sm text-destructive">{query.error}</p>}
      {!query.loading && !query.error && (
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>General settings</CardTitle>
            <CardDescription className="text-xs">
              Changes apply immediately and are recorded in the audit log.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormProvider {...form} formId="settings-form">
              <form
                id="settings-form"
                onSubmit={form.handleSubmit(onSubmit)}
                className="flex flex-col gap-3"
                noValidate
              >
                <FormField
                  control={form.control}
                  name="default_threshold_percent"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel htmlFor="sf-threshold">Default threshold (%)</FormLabel>
                      <FormControl>
                        <Input
                          id="sf-threshold"
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          disabled={!editable}
                          value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                          onChange={(e) =>
                            field.onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
                          }
                          onBlur={field.onBlur}
                          name={field.name}
                          ref={field.ref}
                        />
                      </FormControl>
                      <FormDescription>
                        Applied to new programs; each program can override.
                      </FormDescription>
                      <FormMessage>{form.formState.errors.default_threshold_percent?.message}</FormMessage>
                    </FormItem>
                  )}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="qr_rotation_seconds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="sf-rotation">QR rotation (seconds)</FormLabel>
                        <FormControl>
                          <Input
                            id="sf-rotation"
                            type="number"
                            min={30}
                            max={300}
                            step={1}
                            disabled={!editable}
                            value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                            onChange={(e) =>
                              field.onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
                            }
                            onBlur={field.onBlur}
                            name={field.name}
                            ref={field.ref}
                          />
                        </FormControl>
                        <FormDescription>
                          QR rotation is enforced by the API; the projector follows it automatically.
                        </FormDescription>
                        <FormMessage>{form.formState.errors.qr_rotation_seconds?.message}</FormMessage>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="qr_grace_seconds"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel htmlFor="sf-grace">QR grace period (seconds)</FormLabel>
                        <FormControl>
                          <Input
                            id="sf-grace"
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            disabled={!editable}
                            value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                            onChange={(e) =>
                              field.onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)
                            }
                            onBlur={field.onBlur}
                            name={field.name}
                            ref={field.ref}
                          />
                        </FormControl>
                        <FormMessage>{form.formState.errors.qr_grace_seconds?.message}</FormMessage>
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="late_rule"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel htmlFor="sf-late-rule">Late scans</FormLabel>
                      <Select value={typeof field.value === "string" ? field.value : ""} onValueChange={field.onChange} disabled={!editable}>
                        <FormControl>
                          <SelectTrigger id="sf-late-rule" size="sm" className="w-full">
                            <SelectValue placeholder="Select a late rule" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {LATE_RULE_OPTIONS.map((o) => (
                            <SelectItem key={o.value} value={o.value}>
                              {o.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage>{form.formState.errors.late_rule?.message}</FormMessage>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="certificate_template"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel htmlFor="sf-template">Certificate template</FormLabel>
                      <FormControl>
                        <Input
                          id="sf-template"
                          placeholder="e.g. MYC 2026 Certificate of Participation"
                          disabled={!editable}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage>{form.formState.errors.certificate_template?.message}</FormMessage>
                    </FormItem>
                  )}
                />
                {!editable && (
                  <p className="text-xs text-muted-foreground">Read-only — settings:update required</p>
                )}
                {save.error && (
                  <p role="alert" className="text-xs text-destructive">
                    {save.error}
                  </p>
                )}
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={!editable || save.pending}>
                    {save.pending ? "Saving…" : "Save settings"}
                  </Button>
                </div>
              </form>
            </FormProvider>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
