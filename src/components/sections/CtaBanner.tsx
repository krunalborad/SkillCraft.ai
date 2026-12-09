import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/site/Reveal";
import { useAuth } from "@/hooks/use-auth";

export function CtaBanner() {
  const { user } = useAuth();

  return (
    <section className="relative py-24">
      <div className="mx-auto max-w-7xl px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-primary/30 p-12 text-center md:p-20">
            <div className="absolute inset-0 bg-gradient-hero opacity-20" />
            <div className="absolute inset-0 grid-bg opacity-30" />
            <div className="absolute -top-40 left-1/2 h-80 w-[40rem] -translate-x-1/2 rounded-full bg-primary/30 blur-[100px]" />

            <div className="relative">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/40 bg-background/40 px-4 py-1.5">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span className="text-xs font-medium">Free to start · No card required</span>
              </div>

              <h2 className="mx-auto max-w-3xl font-display text-4xl font-bold leading-[1.05] tracking-tighter md:text-6xl">
                Stop watching tutorials.
                <br />
                <span className="text-gradient">Start actually learning.</span>
              </h2>

              <p className="mx-auto mt-6 max-w-xl text-lg text-muted-foreground">
                {user
                  ? "Pick up where you left off — your progress, streak and tutor chats are waiting."
                  : "Create a free account, pick a course, and your first lesson is two clicks away."}
              </p>

              <div className="mt-10 flex flex-wrap justify-center gap-4">
                {user ? (
                  <Button variant="hero" size="xl" asChild>
                    <Link to="/dashboard">
                      Go to my dashboard <ArrowRight />
                    </Link>
                  </Button>
                ) : (
                  <Button variant="hero" size="xl" asChild>
                    <Link to="/auth">
                      Create free account <ArrowRight />
                    </Link>
                  </Button>
                )}
                <Button variant="glow" size="xl" asChild>
                  <Link to="/courses">Browse courses</Link>
                </Button>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}