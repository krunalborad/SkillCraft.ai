import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Brain, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — SkillCraft" },
      {
        name: "description",
        content:
          "Sign in or create your SkillCraft account to track progress, earn certificates, and climb the leaderboard.",
      },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup";

function friendlyError(message: string | undefined): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("email not confirmed")) {
    return "Your email is not confirmed yet. Check your inbox (and spam) for the confirmation link.";
  }
  if (m.includes("invalid login credentials")) {
    return "No account matches this email and password. If you signed up on another device or preview, sign up here again or use Forgot password.";
  }
  if (m.includes("rate limit")) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  if (m.includes("already registered")) {
    return "This email is already registered. Please sign in.";
  }
  return message ?? "Authentication failed. Please try again.";
}

function AuthPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Dev helper: shows which Supabase project this page talks to.
  useEffect(() => {
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    console.info("[auth] Supabase project:", url ?? "(from process.env)");
  }, []);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [user, loading, navigate]);

  const cleanEmail = () => email.trim().toLowerCase();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNeedsConfirm(false);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/dashboard`,
            data: { full_name: name.trim() },
          },
        });

        if (error) throw error;

        // No error but empty identities means the email already exists.
        if (data.user && data.user.identities?.length === 0) {
          throw new Error("This email is already registered. Please sign in.");
        }

        if (data.session) {
          toast.success("Account created — welcome!");
        } else {
          toast.success("Check your email to confirm your account, then sign in.");
          setNeedsConfirm(true);
          setMode("signin");
          setPassword("");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail(),
          password,
        });

        if (error) {
          if (error.message.toLowerCase().includes("email not confirmed")) {
            setNeedsConfirm(true);
          }
          throw error;
        }
        // On success, onAuthStateChange in use-auth updates the user
        // and the effect above redirects to /dashboard.
      }
    } catch (err: any) {
      console.error("[auth] failed:", err);
      toast.error(friendlyError(err?.message));
    } finally {
      setBusy(false);
    }
  }

  async function resendConfirmation() {
    if (!email.trim()) {
      toast.error("Enter your email first.");
      return;
    }
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: cleanEmail(),
      options: { emailRedirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) toast.error(friendlyError(error.message));
    else toast.success("Confirmation email sent. Check your inbox and spam.");
  }

  async function forgotPassword() {
    if (!email.trim()) {
      toast.error("Enter your email above first, then click Forgot password.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail(), {
      redirectTo: `${window.location.origin}/auth`,
    });
    if (error) toast.error(friendlyError(error.message));
    else toast.success("If that email has an account, a reset link is on its way.");
  }

  return (
    <div className="relative min-h-[80vh] flex items-center justify-center px-6 py-16">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[40rem] w-[40rem] rounded-full bg-gradient-primary blur-[120px] opacity-30 pointer-events-none" />

      <div className="relative w-full max-w-md rounded-3xl bg-gradient-card border border-border/60 p-8 shadow-elegant">
        <Link to="/" className="inline-flex items-center gap-2 mb-6">
          <div className="h-9 w-9 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow">
            <Brain className="h-5 w-5 text-primary-foreground" />
          </div>

          <span className="font-display text-xl font-bold">
            SkillCraft<span className="text-gradient">.ai</span>
          </span>
        </Link>

        <h1 className="font-display text-3xl font-bold tracking-tight">
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h1>

        <form onSubmit={submit} className="space-y-3 mt-6">
          {mode === "signup" && (
            <input
              required
              autoComplete="name"
              placeholder="Display name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
            />
          )}

          <input
            required
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary/60"
          />

          <div className="relative">
            <input
              required
              minLength={6}
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-input border border-border/60 rounded-xl px-4 py-3 pr-12 text-sm focus:outline-none focus:border-primary/60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <Button
            variant="hero"
            type="submit"
            className="w-full"
            disabled={busy}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>

        {mode === "signin" && (
          <div className="mt-4 flex flex-col items-center gap-2 text-sm">
            <button
              type="button"
              onClick={forgotPassword}
              className="text-muted-foreground hover:text-foreground"
            >
              Forgot password?
            </button>
            {needsConfirm && (
              <button
                type="button"
                onClick={resendConfirmation}
                className="text-primary hover:underline"
              >
                Resend confirmation email
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setNeedsConfirm(false);
          }}
          className="mt-5 text-sm text-muted-foreground hover:text-foreground w-full text-center"
        >
          {mode === "signin"
            ? "New here? Create an account"
            : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}