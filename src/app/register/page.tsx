import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import RegisterForm from './RegisterForm';
import { validateSession, getClientIpFromHeaders } from '@/lib/auth';
import { getSafeRedirectPath } from '@/lib/redirects';

type RegisterPageProps = {
  searchParams?: Promise<{
    next?: string | string[];
  }>;
};

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const redirectPath = getSafeRedirectPath(params?.next);
  
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);

  const session = await validateSession(ip);

  if (session) {
    redirect(redirectPath);
  }

  return <RegisterForm redirectPath={redirectPath} />;
}
