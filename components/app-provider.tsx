"use client";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { SWRConfig } from "swr";
import { api } from "@/lib/client";
import type { User } from "@/lib/types";
const AuthDialog = dynamic(() => import("./auth-dialog"));
type Context = {
  accountsAvailable: boolean;
  user: User | null;
  openAuth: (mode?: "login" | "signup", plan?: number) => void;
  choosePlan: (id: number) => Promise<void>;
  notify: (text: string) => void;
  logout: () => Promise<void>;
};
const AppContext = createContext<Context | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw Error("App provider missing");
  return value;
}
export function AppProvider({
  initialUser,
  accountsAvailable = true,
  children,
}: {
  initialUser: User | null;
  accountsAvailable?: boolean;
  children: ReactNode;
}) {
  const [user, setUser] = useState(initialUser),
    [auth, setAuth] = useState<"login" | "signup" | null>(null),
    [pendingPlan, setPendingPlan] = useState<number>(),
    [notice, setNotice] = useState(""),
    [authError, setAuthError] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const loginRequested = searchParams?.has("login") ?? false;
  const handled = useRef(false);
  useEffect(() => {
    if (loginRequested && accountsAvailable) {
      setAuth("login");
      router.replace("/", { scroll: false });
    }
  }, [loginRequested, router, accountsAvailable]);
  useEffect(() => setUser(initialUser), [initialUser]);
  const notify = useCallback((text: string) => setNotice(text), []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function requestPlan(id: number) {
    await api("requests", { planId: id });
    notify("Your request has been sent to Ashish.");
    router.push("/dashboard");
    router.refresh();
  }
  async function choosePlan(id: number) {
    if (!accountsAvailable) {
      notify(
        "Coaching requests are not available yet. Please check back soon.",
      );
      return;
    }
    if (!user) {
      setPendingPlan(id);
      setAuthError("");
      setAuth("signup");
      return;
    }
    if (user.role === "admin") {
      notify("Use a rider account to request coaching.");
      return;
    }
    await requestPlan(id);
  }
  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const url = new URL(window.location.href);
    const error = url.searchParams.get("auth_error");
    if (error) {
      setAuth("login");
      const messages: Record<string, string> = {
        unavailable:
          "This sign-in option is not available yet. Please use email.",
        cancelled: "Sign-in was cancelled. You can try again.",
        existing:
          "An account already uses this email. Please log in with your original sign-in method.",
        email:
          "The provider did not return a verified email. Please use email sign-up.",
      };
      setAuthError(
        messages[error] || "Sign-in could not be verified. Please try again.",
      );
      window.history.replaceState(null, "", "/");
    }
    if (url.hash.startsWith("#signed-in") && initialUser) {
      const plan = Number(new URLSearchParams(url.hash.slice(1)).get("plan"));
      window.history.replaceState(null, "", "/");
      if (plan && initialUser.role === "rider") {
        void requestPlan(plan).catch((e) => {
          notify(e.message);
          router.push("/dashboard");
        });
      } else router.replace("/dashboard");
    }
  }, []); // Process the provider callback once, never on a subsequent UI render.
  async function authenticated(account: User) {
    setUser(account);
    setAuth(null);
    router.refresh();
    if (pendingPlan && account.role === "rider") {
      try {
        await requestPlan(pendingPlan);
      } catch (error) {
        notify((error as Error).message);
        router.push("/dashboard");
      } finally {
        setPendingPlan(undefined);
      }
    } else router.push("/dashboard");
  }
  async function logout() {
    await api("logout", {});
    setUser(null);
    setPendingPlan(undefined);
    router.push("/");
    router.refresh();
  }
  return (
    <SWRConfig
      value={{
        fetcher: (key: string) => api(key),
        shouldRetryOnError: false,
        revalidateOnFocus: true,
        dedupingInterval: 5000,
      }}
    >
      <AppContext.Provider
        value={{
          accountsAvailable,
          user,
          choosePlan,
          notify,
          logout,
          openAuth: (mode = "signup", plan) => {
            if (!accountsAvailable) {
              notify("Accounts are not available yet. Please check back soon.");
              return;
            }
            setPendingPlan(plan);
            setAuthError("");
            setAuth(mode);
          },
        }}
      >
        {children}
        {auth && (
          <AuthDialog
            mode={auth}
            setMode={setAuth}
            pendingPlan={pendingPlan}
            initialError={authError}
            onClose={() => {
              setAuth(null);
              setPendingPlan(undefined);
            }}
            onSuccess={authenticated}
          />
        )}
        <div id="toast" role="status" className={notice ? "show" : ""}>
          {notice}
        </div>
      </AppContext.Provider>
    </SWRConfig>
  );
}
