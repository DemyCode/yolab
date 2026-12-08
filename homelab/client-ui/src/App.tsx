import { lazy, Suspense, useLayoutEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { fromOldBoxPath } from "@/lib/routes";
import { AppShell } from "@/components/AppShell";
import { RecoveryKeyGate } from "@/components/RecoveryKeyGate";
import { Spinner } from "@/components/ui/feedback";
import { LoginPage } from "@/pages/LoginPage";
import { HomePage } from "@/pages/HomePage";
import { AppsPage } from "@/pages/AppsPage";
import { InstallPage } from "@/pages/InstallPage";
import CustomAppPage from "@/pages/CustomAppPage";
import { AppDetailPage } from "@/pages/AppDetailPage";
import { SystemPage } from "@/pages/system/SystemPage";
import { SystemSubPage } from "@/pages/system/SystemSubPage";
import { api, ApiError, setUnauthorizedHandler } from "@/lib/api";
import { forgetAll } from "@/lib/localCache";
import { useResource } from "@/lib/useResource";

const StoragePage = lazy(() =>
  import("@/pages/system/StoragePage").then((m) => ({
    default: m.StoragePage,
  })),
);
const BackupsPage = lazy(() =>
  import("@/pages/system/BackupsPage").then((m) => ({
    default: m.BackupsPage,
  })),
);
const BackupTimelinePage = lazy(() =>
  import("@/pages/system/BackupTimelinePage").then((m) => ({
    default: m.BackupTimelinePage,
  })),
);
const NodesPage = lazy(() =>
  import("@/pages/system/NodesPage").then((m) => ({ default: m.NodesPage })),
);
const UpdatesPage = lazy(() =>
  import("@/pages/system/UpdatesPage").then((m) => ({
    default: m.UpdatesPage,
  })),
);
const LogsPage = lazy(() =>
  import("@/pages/system/LogsPage").then((m) => ({ default: m.LogsPage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/system/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);

function OldBoxPath() {
  const { pathname } = useLocation();
  return <Navigate to={fromOldBoxPath(pathname)} replace />;
}

function Loading() {
  return (
    <div className="flex justify-center py-24">
      <Spinner />
    </div>
  );
}

function checkSession(): Promise<boolean> {
  return api.get("/api/status").then(
    () => true,
    (e: unknown) => !(e instanceof ApiError && e.isUnauthorized),
  );
}

function forgetSession(setLoggedIn: (loggedIn: boolean) => void) {
  forgetAll();
  setLoggedIn(false);
}

export default function App() {
  const session = useResource("session", checkSession);
  const [chosen, setLoggedIn] = useState<boolean | null>(null);
  const loggedIn = chosen ?? session.data ?? null;

  useLayoutEffect(() => {
    if (!loggedIn) return;
    setUnauthorizedHandler(() => forgetSession(setLoggedIn));
    return () => setUnauthorizedHandler(null);
  }, [loggedIn]);

  if (loggedIn === null) return null;
  if (!loggedIn) return <LoginPage onLogin={() => setLoggedIn(true)} />;

  return (
    <>
      <RecoveryKeyGate />
      <BrowserRouter>
        <Routes>
          <Route
            element={<AppShell onLogout={() => forgetSession(setLoggedIn)} />}
          >
            <Route path="/" element={<HomePage />} />
            <Route path="/app/:instanceName" element={<AppDetailPage />} />
            <Route path="/add" element={<AppsPage />} />
            <Route path="/add/custom" element={<CustomAppPage />} />
            <Route path="/add/:appId" element={<InstallPage />} />
            <Route path="/system" element={<SystemPage />} />
            <Route
              path="/system/storage"
              element={
                <SystemSubPage title="Storage">
                  <Suspense fallback={<Loading />}>
                    <StoragePage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route
              path="/system/backups"
              element={
                <SystemSubPage
                  title="Backups"
                  subtitle="Copies of your data, kept somewhere else."
                >
                  <Suspense fallback={<Loading />}>
                    <BackupsPage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route
              path="/system/backups/:namespace"
              element={
                <Suspense fallback={<Loading />}>
                  <BackupTimelinePage />
                </Suspense>
              }
            />
            <Route
              path="/system/machines"
              element={
                <SystemSubPage
                  title="Machines"
                  subtitle="Every machine that makes up your home server."
                >
                  <Suspense fallback={<Loading />}>
                    <NodesPage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route
              path="/system/updates"
              element={
                <SystemSubPage
                  title="Updates"
                  subtitle="What version your machines are running."
                >
                  <Suspense fallback={<Loading />}>
                    <UpdatesPage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route
              path="/system/settings"
              element={
                <SystemSubPage
                  title="Settings"
                  subtitle="How YoLab behaves on all your machines."
                >
                  <Suspense fallback={<Loading />}>
                    <SettingsPage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route
              path="/system/logs"
              element={
                <SystemSubPage
                  title="Logs"
                  subtitle="Everything the machine has been saying."
                >
                  <Suspense fallback={<Loading />}>
                    <LogsPage />
                  </Suspense>
                </SystemSubPage>
              }
            />
            <Route path="/box/*" element={<OldBoxPath />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </>
  );
}
