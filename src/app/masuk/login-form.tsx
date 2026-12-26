"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { loginAction } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, { email: "" });
  const [visible, setVisible] = useState(false);
  return (
    <form action={action} className="mt-5 grid gap-5">
      <Field label="Email">
        {(props) => <input {...props} name="email" type="email" autoComplete="username" defaultValue={state.email} required />}
      </Field>
      <Field label="Kata sandi">
        {(props) => (
          <span className="flex flex-wrap gap-2">
            <input
              {...props}
              className={`${props.className} flex-1 basis-40`}
              name="password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
            <Button variant="garis" className="min-w-20" aria-controls={props.id} onClick={() => setVisible(!visible)}>
              {visible ? "Tutup" : "Lihat"} <span className="sr-only">sandi</span>
            </Button>
          </span>
        )}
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
