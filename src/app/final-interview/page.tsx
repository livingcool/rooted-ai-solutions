import { redirect } from "next/navigation";

export default function FinalInterviewRedirectPage({
    searchParams,
}: {
    searchParams?: { token?: string };
}) {
    const token = searchParams?.token;
    if (token) {
        redirect(`/ai-interview?token=${encodeURIComponent(token)}`);
    }
    redirect("/final-interview-login");
}
