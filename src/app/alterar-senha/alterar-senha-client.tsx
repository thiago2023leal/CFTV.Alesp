"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { alterarMinhaSenha } from "@/services/usuarios";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/password-input";

export function AlterarSenhaClient({ obrigatoria, email }: { obrigatoria: boolean; email: string }) {
  const router = useRouter();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (nova.length < 8) return setErro("A nova senha precisa ter pelo menos 8 caracteres.");
    if (nova !== confirmacao) return setErro("A confirmação não confere com a nova senha.");
    if (nova === atual) return setErro("A nova senha precisa ser diferente da atual.");
    setEnviando(true);
    try {
      await alterarMinhaSenha(atual, nova);
      toast.success("Senha alterada");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível alterar a senha.");
    } finally {
      setEnviando(false);
    }
  }

  async function sair() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-6">
          <form onSubmit={salvar} className="flex flex-col gap-4">
            <div className="flex flex-col items-center gap-3 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                <KeyRound className="size-7" />
              </div>
              <div>
                <h1 className="font-heading text-lg font-semibold">
                  {obrigatoria ? "Crie a sua senha" : "Alterar senha"}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {obrigatoria
                    ? "Você entrou com uma senha provisória definida pelo administrador. Para continuar, crie uma senha só sua."
                    : `Conta: ${email}`}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="senha-atual">{obrigatoria ? "Senha provisória" : "Senha atual"}</Label>
              <PasswordInput
                id="senha-atual"
                autoComplete="current-password"
                value={atual}
                onChange={(e) => setAtual(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="senha-nova">Nova senha</Label>
              <PasswordInput
                id="senha-nova"
                autoComplete="new-password"
                value={nova}
                onChange={(e) => setNova(e.target.value)}
                maxLength={72}
                required
              />
              <p className="text-xs text-muted-foreground">Mínimo de 8 caracteres.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="senha-confirmacao">Confirme a nova senha</Label>
              <PasswordInput
                id="senha-confirmacao"
                autoComplete="new-password"
                value={confirmacao}
                onChange={(e) => setConfirmacao(e.target.value)}
                maxLength={72}
                required
              />
            </div>

            {erro && (
              <p role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}

            <Button type="submit" disabled={enviando}>
              {enviando && <Loader2 className="size-4 animate-spin" />}
              Salvar nova senha
            </Button>

            <div className="flex justify-between">
              {obrigatoria ? (
                <span />
              ) : (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard">
                    <ArrowLeft className="size-4" />
                    Voltar
                  </Link>
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" onClick={sair}>
                <LogOut className="size-4" />
                Sair
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
