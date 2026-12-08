import { lazy, useEffect, useRef, type ComponentType, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "./auth";
import { Layout } from "./components/Layout";
import { PageLoading } from "./components/Boundary";
import { installSpatialNavigation } from "./gamepad";
import { GameDetail } from "./pages/GameDetail";
import { Home } from "./pages/Home";
import { Library } from "./pages/Library";
import { Login } from "./pages/Login";
import { useTheme } from "./theme";

/**
 * Pages other than Home, Library and a game's page load the first time they're opened, so the
 * app starts with a fraction of the code. They're fetched in the background once the first page
 * is up (see preloadPages), so moving around stays instant.
 */
const loaders: Array<() => Promise<unknown>> = [];
function page<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  loaders.push(load);
  return lazy(() => load().then((m) => ({ default: m[name] as ComponentType })));
}

const Apps = page(() => import("./pages/Apps"), "Apps");
const Browser = page(() => import("./pages/Browser"), "Browser");
const DeviceApps = page(() => import("./pages/DeviceApps"), "DeviceApps");
const Wishlist = page(() => import("./pages/Wishlist"), "Wishlist");
const Requests = page(() => import("./pages/Requests"), "Requests");
const Calendar = page(() => import("./pages/Calendar"), "Calendar");
const Discover = page(() => import("./pages/Discover"), "Discover");
const DiscoverGame = page(() => import("./pages/DiscoverGame"), "DiscoverGame");
const StoreGame = page(() => import("./pages/StoreGame"), "StoreGame");
const Downloads = page(() => import("./pages/Downloads"), "Downloads");
const Emulation = page(() => import("./pages/Emulation"), "Emulation");
const EmulationSystem = page(() => import("./pages/Emulation"), "EmulationSystem");
const EmulatorSetup = page(() => import("./pages/EmulatorSetup"), "EmulatorSetup");
const PlayInBrowser = page(() => import("./pages/PlayInBrowser"), "PlayInBrowser");
const Updates = page(() => import("./pages/Updates"), "Updates");
const News = page(() => import("./pages/News"), "News");
const Profile = page(() => import("./pages/Profile"), "Profile");
const Settings = page(() => import("./pages/Settings"), "Settings");
const Screenshots = page(() => import("./pages/Screenshots"), "Screenshots");
const GameNight = page(() => import("./pages/GameNight"), "GameNight");

/** Fetches every other page's code when the browser is idle after the first page has drawn. */
function preloadPages() {
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
  setTimeout(() => idle(() => loaders.forEach((l) => void l().catch(() => {}))), 1500);
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoading />;
  if (!me) return <Navigate to={`/login?returnTo=${encodeURIComponent(location.pathname)}`} replace />;
  return <>{children}</>;
}

export function App() {
  useTheme(); // applies the saved theme on load
  const navigate = useNavigate();
  // Installed once: navigate changes on every page, and reinstalling stopped the gamepad.
  const back = useRef(() => navigate(-1));
  back.current = () => navigate(-1);
  useEffect(() => installSpatialNavigation(() => back.current()), []);
  useEffect(preloadPages, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Home />} />
        <Route path="library" element={<Library />} />
        <Route path="updates" element={<Updates />} />
        <Route path="games/:id" element={<GameDetail />} />
        <Route path="news" element={<News />} />
        <Route path="discover" element={<Discover />} />
        <Route path="discover/:provider/:id" element={<DiscoverGame />} />
        <Route path="store/:addon/:id" element={<StoreGame />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="requests" element={<Requests />} />
        <Route path="game-night" element={<GameNight />} />
        <Route path="screenshots" element={<Screenshots />} />
        <Route path="emulation" element={<Emulation />} />
        <Route path="play/:id" element={<PlayInBrowser />} />
        <Route path="emulation/setup" element={<EmulatorSetup />} />
        <Route path="emulation/:platform" element={<EmulationSystem />} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin" element={<Navigate to="/settings" replace />} />
        <Route path="settings/:section?" element={<Settings />} />
        <Route path="downloads" element={<Downloads />} />
        <Route path="apps" element={<Apps />} />
        <Route path="browser" element={<Browser />} />
        <Route path="handheld" element={<DeviceApps />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
