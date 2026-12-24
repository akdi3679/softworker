import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Metrics = {
  total_samples: number;
  pending_samples: number;
  completed_samples: number;
  total_companies: number;
  total_standards: number;
  total_reports: number;
  compliant_samples: number;
  compliance_rate: number;
};

type RecentSample = {
  id: string;
  sample_code: string;
  product_name: string;
  status: string;
  reception_date: string;
  client_name: string;
};

const statusVariant = (status: string): "default" | "success" | "warning" | "destructive" | "info" => {
  switch (status) {
    case "received": return "info";
    case "in_progress": return "warning";
    case "completed": return "success";
    case "rejected": return "destructive";
    default: return "default";
  }
};

export default function Dashboard() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [recentSamples, setRecentSamples] = useState<RecentSample[]>([]);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [met, recent, proj] = await Promise.all([
        invoke<Metrics>("food_lab_dashboard_metrics"),
        invoke<RecentSample[]>("food_lab_recent_samples", { limit: 5 }),
        invoke<any>("project_summary"),
      ]);
      setMetrics(met);
      setRecentSamples(recent);
      setProjectInfo(proj);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  if (!metrics || !projectInfo) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-muted-foreground">Loading dashboard...</p>
      </div>
    );
  }

  const complianceColor = metrics.compliance_rate >= 80
    ? "text-emerald-700 bg-emerald-50 border-emerald-200"
    : metrics.compliance_rate >= 50
    ? "text-amber-700 bg-amber-50 border-amber-200"
    : "text-red-700 bg-red-50 border-red-200";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
        <p className="text-muted-foreground">Overview of your laboratory operations</p>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6 text-sm text-red-700">{error}</CardContent>
        </Card>
      )}

      {/* Project Info */}
      <Card>
        <CardHeader>
          <CardDescription>PROJECT</CardDescription>
          <CardTitle className="text-2xl">{projectInfo.name}</CardTitle>
          <CardDescription>
            {projectInfo.business_name} · {projectInfo.admin_email}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>📊 {projectInfo.table_count} tables</span>
            <span>📝 {projectInfo.event_count} events</span>
            <span className={projectInfo.audit_ok ? "text-emerald-700" : "text-red-700"}>
              {projectInfo.audit_ok ? "✅ Audit chain intact" : "❌ Audit chain broken"}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader className="pb-2">
            <CardDescription className="text-blue-800">TOTAL SAMPLES</CardDescription>
            <CardTitle className="text-4xl text-blue-900">{metrics.total_samples}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-blue-700">
              {metrics.pending_samples} pending · {metrics.completed_samples} completed
            </p>
          </CardContent>
        </Card>

        <Card className={`border ${complianceColor}`}>
          <CardHeader className="pb-2">
            <CardDescription className={complianceColor.split(" ")[0]}>COMPLIANCE RATE</CardDescription>
            <CardTitle className={`text-4xl ${complianceColor.split(" ")[0]}`}>
              {metrics.compliance_rate}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {metrics.compliant_samples} of {metrics.completed_samples} compliant
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>COMPANIES</CardDescription>
            <CardTitle className="text-4xl">{metrics.total_companies}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>STANDARDS</CardDescription>
            <CardTitle className="text-4xl">{metrics.total_standards}</CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>REPORTS</CardDescription>
            <CardTitle className="text-4xl">{metrics.total_reports}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Recent Samples */}
      <Card>
        <CardHeader>
          <CardDescription>RECENT SAMPLES</CardDescription>
        </CardHeader>
        <CardContent>
          {recentSamples.length === 0 ? (
            <p className="text-sm text-muted-foreground">No samples yet.</p>
          ) : (
            <div className="space-y-2">
              {recentSamples.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between p-3 rounded-md border bg-muted/40"
                >
                  <div>
                    <div className="font-mono font-bold text-sm">{s.sample_code}</div>
                    <div className="text-sm text-muted-foreground mt-0.5">
                      {s.product_name} · {s.client_name}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      Received: {new Date(s.reception_date).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge variant={statusVariant(s.status)} className="uppercase">
                    {s.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* System Status */}
      <Card>
        <CardHeader>
          <CardDescription>SYSTEM STATUS</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🔒</span>
              <div>
                <div className="text-sm font-semibold">Encryption</div>
                <div className="text-xs text-muted-foreground">SQLCipher at rest</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl">{projectInfo.audit_ok ? "✅" : "❌"}</span>
              <div>
                <div className="text-sm font-semibold">Audit Chain</div>
                <div className="text-xs text-muted-foreground">{projectInfo.audit_entries} entries</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-2xl">📦</span>
              <div>
                <div className="text-sm font-semibold">Events</div>
                <div className="text-xs text-muted-foreground">{projectInfo.event_count} recorded</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}