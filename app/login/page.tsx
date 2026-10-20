"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Mail, Loader2, CheckCircle2, LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CONFIG } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [modo, setModo] = useState<"password" | "enlace">("password");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [estado, setEstado] = useState<"idle" | "enviando" | "enviado">("idle");
  const [error, setError] = useState<string | null>(
    params.get("error") ? "El enlace no es válido o ha caducado. Solicita uno nuevo." : null,
  );

  async function onPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEstado("enviando");
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(
        /invalid/i.test(error.message)
          ? "Email o contraseña incorrectos. Si aún no tienes contraseña, entra con enlace y créala en Mi setter."
          : "No se ha podido entrar. Inténtalo de nuevo.",
      );
      setEstado("idle");
    } else {
      router.replace("/");
      router.refresh();
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEstado("enviando");
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setError("No hemos podido enviar el enlace. Revisa el email e inténtalo de nuevo.");
      setEstado("idle");
    } else {
      setEstado("enviado");
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-xl">{CONFIG.nombrePanel}</CardTitle>
        <CardDescription>
          {modo === "password" ? "Entra con tu email y contraseña." : "Te enviaremos un enlace de acceso a tu email."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {modo === "password" ? (
          <form onSubmit={onPassword} className="space-y-3">
            <Input type="email" required autoComplete="email" placeholder="tu@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={estado === "enviando"}>
              {estado === "enviando" ? <Loader2 className="animate-spin" /> : <LogIn />}
              Entrar
            </Button>
            <button
              type="button"
              className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => {
                setModo("enlace");
                setError(null);
              }}
            >
              No tengo contraseña: entrar con enlace por email
            </button>
          </form>
        ) : estado === "enviado" ? (
          <div className="flex items-start gap-3 text-sm">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-chart-2" />
            <p>
              Te hemos enviado un enlace a <strong>{email}</strong>. Ábrelo desde este mismo dispositivo para entrar.
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <Input
              type="email"
              required
              autoComplete="email"
              placeholder="tu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={estado === "enviando"}>
              {estado === "enviando" ? <Loader2 className="animate-spin" /> : <Mail />}
              Enviarme el enlace
            </Button>
            <button
              type="button"
              className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => {
                setModo("password");
                setError(null);
              }}
            >
              Entrar con contraseña
            </button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
