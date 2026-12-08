import { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabase } from "@/integrations/supabase/client";
import { findCareerProfile } from "@/data/careersData";
import JobDetailClient from "./JobDetailClient";

interface Props {
  params: {
    slug: string;
  };
}

async function resolveJob(slugOrId: string) {
  const profile = findCareerProfile(slugOrId);
  const targetId = profile?.jobId || slugOrId;
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      targetId
    );

  if (isUuid) {
    const { data: job } = await supabase
      .from("jobs" as any)
      .select("*")
      .eq("id", targetId)
      .single();

    if (job) {
      return { job, profile };
    }
  }

  if (profile) {
    return {
      job: {
        id: profile.jobId,
        title: profile.title,
        department: profile.department,
        type: profile.type,
        location: profile.location,
        description: profile.summary,
        requirements:
          profile.skills?.map((s) => `${s.skill} (${s.priority})`) || [],
        is_active: true,
      },
      profile,
    };
  }

  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const resolved = await resolveJob(params.slug);
  if (!resolved) {
    return { title: "Role Not Found | RootedAI" };
  }

  const title = resolved.profile?.title || (resolved.job as any).title;
  const description =
    resolved.profile?.summary ||
    `Apply for ${title} at RootedAI — Industrial AI & Computer Vision.`;

  return {
    title: `${title} | Careers | RootedAI`,
    description,
    alternates: {
      canonical: `/careers/${resolved.profile?.slug || params.slug}`,
    },
  };
}

export default async function JobDetailPage({ params }: Props) {
  const resolved = await resolveJob(params.slug);
  if (!resolved) {
    notFound();
  }

  return <JobDetailClient job={resolved.job} profile={resolved.profile} />;
}
