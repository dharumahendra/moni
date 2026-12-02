"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconArrowRight, IconLock, IconMail, IconUser } from "@tabler/icons-react";
import { Button, Input, PasswordInput } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { applyApiError } from "@/lib/formErrors";
import { registerSchema, type RegisterValues } from "@/lib/validation/auth";
import { FormError } from "./FormError";

const authInput = "h-12 rounded-xl bg-page";

export function RegisterForm() {
  const { register: registerAccount } = useAuth();
  const [formError, setFormError] = useState<string>();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(undefined);
    try {
      await registerAccount(values);
    } catch (error) {
      setFormError(applyApiError(error, setError, ["name", "email", "password"], { EMAIL_TAKEN: "email" }));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Input
        label={copy.auth.name}
        className={authInput}
        leadingIcon={<IconUser size={18} />}
        autoComplete="name"
        placeholder={copy.auth.namePlaceholder}
        error={errors.name?.message}
        {...register("name")}
      />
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
        autoComplete="new-password"
        placeholder={copy.auth.passwordPlaceholderRegister}
        hint={copy.auth.passwordHint}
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
        {copy.auth.registerSubmit}
        <IconArrowRight size={18} aria-hidden />
      </Button>
    </form>
  );
}
