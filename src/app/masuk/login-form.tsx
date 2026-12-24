"use client";

import { useActionState } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { loginAction } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { email: "" });
  return (
    <form action={action} className="mt-5 grid gap-5">
      <Field label="Email">
        {(props) => <input {...props} name="email" type="email" autoComplete="username" defaultValue={state.email} required />}
      </Field>
      <Field label="Kata sandi">
        {(props) => <input {...props} name="password" type="password" autoComplete="current-password" required />}
      </Field>
      {state.error && (
        <p role="alert" className="font-semibold text-merah">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" pending={pending}>
        Masuk
      </Button>
    </form>
  );
}
