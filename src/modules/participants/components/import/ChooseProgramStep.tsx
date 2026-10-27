import { CalendarRange } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import type { Program } from "@/types/domain";

interface ChooseProgramStepProps {
  programs: Program[];
  loading: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onContinue: () => void;
}

/** Step 1 — pick the program the application form responses belong to. */
export function ChooseProgramStep({
  programs,
  loading,
  selectedId,
  onSelect,
  onContinue,
}: ChooseProgramStepProps) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <h2 className="flex items-center gap-1.5 text-sm font-medium">
        <CalendarRange className="size-4 text-primary" /> Choose a program
      </h2>
      <p className="text-xs text-muted-foreground">
        Responses are imported into one program. Eligibility percentages for every enrolled participant are
        recomputed by the server when the import is committed.
      </p>
      {loading ? (
        <Skeleton className="h-8 w-64" />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Select value={selectedId} onValueChange={onSelect}>
            <SelectTrigger className="h-8 w-72" aria-label="Program to import into">
              <SelectValue placeholder="Select a program…" />
            </SelectTrigger>
            <SelectContent>
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" disabled={!selectedId} onClick={onContinue}>
            Continue
          </Button>
        </div>
      )}
    </section>
  );
}
