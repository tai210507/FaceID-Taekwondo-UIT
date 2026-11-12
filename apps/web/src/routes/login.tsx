import { createFileRoute } from "@tanstack/react-router";

import { SignInPage } from "@/features/auth/components/sign-in-page";

export const Route = createFileRoute("/login")({ component: SignInPage });
