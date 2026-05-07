import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import LoginForm from './LoginForm';
import { validateSession, getClientIpFromHeaders } from '@/lib/auth';
import { getSafeRedirectPath } from '@/lib/redirects';

type LoginPageProps = {
  searchParams?: Promise<{
    next?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const redirectPath = getSafeRedirectPath(params?.next);
  
  const headerStore = await headers();
  const ip = getClientIpFromHeaders(headerStore);

  const session = await validateSession(ip);

  if (session) {
    redirect(redirectPath);
  }

  return <LoginForm redirectPath={redirectPath} />;
}
