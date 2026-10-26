import { Link } from "react-router-dom";
import { BarChart3, Plus, ScanLine, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { usePermission } from "@/hooks/usePermission";

/** Shortcuts to the most common tasks; every target page enforces its own rules. */
export function QuickActionsCard() {
  const { can } = usePermission();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {(can("sessions:create") || can("sessions:open")) && (
          <Button size="sm" variant="outline" asChild>
            <Link to="/sessions">
              <Plus /> New / open session
            </Link>
          </Button>
        )}
        {can("participants:import") && (
          <Button size="sm" variant="outline" asChild>
            <Link to="/participants">
              <Upload /> Import
            </Link>
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to="/scan">
            <ScanLine /> Open scan screen (phone)
          </Link>
        </Button>
        {can("reports:read") && (
          <Button size="sm" variant="outline" asChild>
            <Link to="/reports">
              <BarChart3 /> Reports
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
