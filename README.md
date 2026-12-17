# PASCAL 83

Secure alumni association management application for Pantheerankave High School, SSLC Batch 1983.

## Stack

- Next.js 15 + TypeScript
- Supabase PostgreSQL, phone-number and PIN sign-in, and four-level Row Level Security
- Server-side authorization and transactional Excel imports
- Responsive, installable PWA

## Setup

If you are launching with the existing Pascal-83 Supabase project, skip database creation and initial Super Admin provisioning. The app uses the accounts and policies already in that project.

1. Create a Supabase project. Keep the Data API and Supabase's email/password Auth provider enabled. The app uses private Auth identifiers internally and does not send email or SMS.
2. Run `supabase/schema.sql` and migrations 005 through 010 in the Supabase SQL editor. Existing projects should apply only outstanding migrations. Migration 008 installs clean roster replacement, 009 enables staff PIN resets, and 010 lets the Super Admin assign Leader duties to staff accounts.
3. Copy `.env.example` to `.env.local` and provide the project URL, anon key and server-only service-role key.
4. Create the initial Super Admin phone user in Supabase Authentication. In a service-role SQL session, call:

   ```sql
   select public.bootstrap_super_admin('AUTH_USER_UUID', '+91XXXXXXXXXX', 'Super Admin');
   ```

5. Install and run:

   ```powershell
   npm.cmd ci
   npm.cmd run dev
   ```

6. Provision the Super Admin's permanent PIN using the private server-side owner setup, then sign in with the registered number and PIN.

## Deploy from GitHub

1. Extract the archive and commit its contents to your private GitHub repository. Keep `package.json` at the repository root.
2. Open your existing Vercel project or import the repository in Vercel with the **Next.js** preset.
3. In **Settings → Environment Variables**, add `SUPABASE_SECRET_KEY` for **Production** and mark it sensitive. Use the secret key from the existing Pascal-83 project under **Supabase → Project Settings → API Keys**. If you already use a legacy service-role key, set it under `SUPABASE_SERVICE_ROLE_KEY` instead. Keep the value in Vercel.

4. Deploy, then open the generated HTTPS URL and check Super Admin sign-in and the **People & roles** page. Change any PIN shared during development before sharing the live URL. If you change a Vercel environment variable, redeploy. If sign-in is unavailable, check Vercel's runtime logs for `[pascal83/sign-in]`. You can also run `npm run check:deploy` locally with `.env.local` to verify the key, PIN schema and Super Admin without modifying data.

The app uses server-side authentication and API routes, so deploy it to a Next.js host such as Vercel. Only upload Excel through the signed-in Super Admin area. Keep the workbook and real environment files outside GitHub.

The archive includes the public URL and anon key for the existing Pascal-83 project. When switching projects, set both `NEXT_PUBLIC_SUPABASE_URL` and that project's public key under `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Use the matching server key.

[Deploy from GitHub with Vercel](https://vercel.com/docs/git/vercel-for-github) · [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Authentication and roles

Everyone starts with the same phone-number form. An active Member can open their assigned group, leader contact and association office contacts using their registered number. The member directory remains restricted to authorized staff. Leaders, Admins and Super Admin use their registered number and four-digit PIN. Super Admin can manage Admins, Leaders and Members and is the only role allowed to import or replace Excel data. Admin can manage and delegate privileges to Leaders and Members, but cannot control another Admin or the Super Admin.

Admins and Super Admin can open **Leader workspace** to view and call a leader’s assigned members. In **People & roles**, Admins manage Leader PINs, and Super Admin manages Leader and Admin PINs. A reset signs the target out and issues a temporary PIN that opens setup and expires after 24 hours. The issuer sees the temporary PIN when it is created. The directory shows setup status, and saved PINs use one-way credentials. Leaders and admins can use **Change PIN** in the menu. A promotion from Member to Leader or Admin, or from Leader to Admin, requires a new initial PIN.

In **People & roles**, the Super Admin can enable **Also serves as a Leader** under **Additional roles** on an Admin or Super Admin account. That account can choose its administrative dashboard or its own Leader workspace at sign-in with the same PIN.

The **Association Leadership** page is restricted to the Super Admin and controls the President, Secretary and Treasurer contacts shown to Members and Leaders.

## Excel contract

Worksheet: `Member list`. Exact columns: `Id`, `Member Name`, `Mobile Number`, `Group`, `Leader Name`, `Leader Mobile Number`.

Rows with blank leader fields or marked `Not Assigned` stay unassigned. Names can repeat. Duplicate member mobile records remain in the members table but are intentionally not linked to a login account until an admin resolves them.

Confirming an Excel import backs up the current setup, then replaces members, leaders, groups, assignments, non-owner accounts, and configured Association Leadership contacts. The Super Admin login and historical records are preserved.

## Security notes

- Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser.
- Preserve the server-only credential configuration when backing up or restoring the database.
- Deploy behind HTTPS (Vercel or equivalent).
- RLS policies enforce member-self, leader-assignment and Super-Admin access at the database layer.
- Full replacements create a JSON database backup before changing records and run as a single PostgreSQL transaction.
