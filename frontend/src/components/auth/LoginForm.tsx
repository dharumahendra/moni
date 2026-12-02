"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconArrowRight, IconLock, IconMail } from "@tabler/icons-react";
import { Button, Input, PasswordInput } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { applyApiError } from "@/lib/formErrors";
import { loginSchema, type LoginValues } from "@/lib/validation/auth";
import { FormError } from "./FormError";

const authInput = "h-12 rounded-xl bg-page";

export function LoginForm() {
  const { login } = useAuth();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      await login(values);
      // GuestOnly mengarahkan ke halaman tujuan setelah status berubah.
    } catch (error) {
      setFormError(applyApiError(error, setError, ["email", "password"]));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Input
        label={copy.auth.email}
        className={authInput}
        leadingIcon={<IconMail size={18} />}
        type="email"
        autoComplete="email"
        placeholder={copy.auth.emailPlaceholder}
        error={errors.email?.message}
        {...register("email")}
      />
      <PasswordInput
        label={copy.auth.password}
        className={authInput}
        leadingIcon={<IconLock size={18} />}
        autoComplete="current-password"
        placeholder={copy.auth.passwordPlaceholderLogin}
        error={errors.password?.message}
        {...register("password")}
      />
      <FormError message={formError} />
      <Button
        type="submit"
        fullWidth
        loading={isSubmitting}
        loadingLabel={copy.auth.submitting}
        className="h-[50px] rounded-xl text-[15px] font-bold shadow-[0_8px_20px_rgba(52,116,198,0.25)]"
      >
        {copy.auth.loginSubmit}
        <IconArrowRight size={18} aria-hidden />
      </Button>
    </form>
  );
}
