/**
 * Classic shadcn Form wrapper over React Hook Form.
 * shadcn v4 replaced this with Field components; we keep the RHF wrapper because
 * AGENTS.md mandates "Forms: React Hook Form + Zod" and it gives us
 * FormField/FormItem/FormLabel/FormControl/FormMessage ergonomics.
 */
import * as React from "react";
import * as RHF from "react-hook-form";
import { cn } from "@/lib/utils";

const Form = React.createContext<{ formId: string } | null>(null);

function useFormContext(): { formId: string } {
  const ctx = React.useContext(Form);
  if (!ctx) throw new Error("Form components must be used inside <Form>");
  return ctx;
}

type FormFieldProps<T extends RHF.FieldValues> = {
  control: RHF.Control<T>;
  name: RHF.FieldPath<T>;
  render: (props: { field: RHF.ControllerRenderProps<T, RHF.FieldPath<T>> }) => React.ReactNode;
};

function FormField<T extends RHF.FieldValues>({ control, name, render }: FormFieldProps<T>) {
  return (
    <RHF.Controller
      control={control}
      name={name}
      render={({ field }) => <>{render({ field })}</>}
    />
  );
}

function FormItem({ className, ...props }: React.ComponentProps<"div">) {
  const { formId } = useFormContext();
  return <div id={`${formId}-item`} className={cn("flex flex-col gap-1", className)} {...props} />;
}

function FormLabel({ className, ...props }: React.ComponentProps<"label">) {
  const { formId } = useFormContext();
  return <label htmlFor={`${formId}-item`} className={cn("text-xs font-medium text-foreground", className)} {...props} />;
}

function FormControl(props: React.ComponentProps<"div">) {
  return <div {...props} />;
}

function FormMessage({ className, children, ...props }: React.ComponentProps<"p">) {
  const { formId } = useFormContext();
  return (
    <p id={`${formId}-message`} role="alert" className={cn("text-xs text-destructive", className)} {...props}>
      {children}
    </p>
  );
}

function FormDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-xs text-muted-foreground", className)} {...props} />;
}

/** Wraps a react-hook-form instance; generates ids for label/control wiring. */
function FormProvider<T extends RHF.FieldValues>({
  formId,
  children,
  ...form
}: { formId: string; children: React.ReactNode } & RHF.UseFormReturn<T>) {
  return (
    <Form.Provider value={React.useMemo(() => ({ formId }), [formId])}>
      <RHF.FormProvider {...form}>{children}</RHF.FormProvider>
    </Form.Provider>
  );
}

export { Form, FormProvider, FormField, FormItem, FormLabel, FormControl, FormMessage, FormDescription };
