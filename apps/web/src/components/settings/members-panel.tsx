'use client';

import {
  assignableRoles,
  type CreateInvitationInput,
  createInvitationSchema,
  type InvitationDto,
  type MemberDto,
  Permission,
  Role,
} from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Input, Select } from '@/components/ui/input';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { useCan, useOrganization, useSession } from '../session-context';

type Feedback = { kind: 'success' | 'error'; message: string } | null;

export function MembersPanel() {
  const t = useTranslations('members');
  const tRoles = useTranslations('roles');
  const format = useFormatter();
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const { user } = useSession();
  const canManage = useCan(Permission.MEMBERS_MANAGE);
  const myRole = organization.myRole;
  const base = `/orgs/${organization.id}`;

  const [members, reloadMembers] = useResource<MemberDto[]>(`${base}/members`);
  const [invitations, reloadInvitations] = useResource<InvitationDto[]>(
    canManage ? `${base}/invitations` : null,
  );
  const [feedback, setFeedback] = useState<Feedback>(null);

  const run = async (action: () => Promise<unknown>, success: string, after: () => void) => {
    setFeedback(null);
    try {
      await action();
      setFeedback({ kind: 'success', message: success });
      after();
    } catch (error) {
      setFeedback({ kind: 'error', message: errorMessage(error) });
    }
  };

  const canEditMember = (member: MemberDto) =>
    canManage && member.userId !== user.id && (myRole === Role.OWNER || member.role !== Role.OWNER);

  return (
    <div className="flex flex-col gap-6">
      {feedback ? <Alert variant={feedback.kind}>{feedback.message}</Alert> : null}

      <Card className="p-0">
        <div className="p-6 pb-2">
          <h2 className="text-lg font-semibold">{t('title')}</h2>
        </div>
        {members.status === 'loading' ? (
          <p className="px-6 pb-6" role="status">
            {t('loading')}
          </p>
        ) : null}
        {members.status === 'error' ? (
          <Alert variant="error" className="mx-6 mb-6">
            {errorMessage(members.error)}
          </Alert>
        ) : null}
        {members.status === 'success' ? (
          <TableScroll label={t('title')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{t('title')}</caption>
              <thead className="border-y bg-muted/50 text-start text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('name')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('role')}
                  </th>
                  <th scope="col" className="hidden px-6 py-2 text-start font-medium md:table-cell">
                    {t('joined')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-end font-medium">
                    <span className="sr-only">{t('actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {members.data.map((member) => {
                  const isSelf = member.userId === user.id;
                  // Le dernier propriétaire ne peut pas partir : le bouton serait refusé par l'API.
                  const isLastOwner =
                    member.role === Role.OWNER &&
                    members.data.filter((m) => m.role === Role.OWNER).length === 1;
                  return (
                    <tr key={member.id} data-testid={`member-${member.email}`}>
                      <td className="px-6 py-3">
                        <div className="font-medium">
                          <bdi>{member.fullName}</bdi>{' '}
                          {isSelf ? (
                            <span className="text-muted-foreground">({t('you')})</span>
                          ) : null}
                        </div>
                        <div className="text-muted-foreground">
                          <bdi>{member.email}</bdi>
                        </div>
                      </td>
                      <td className="px-6 py-3">
                        {canEditMember(member) ? (
                          <Select
                            aria-label={t('roleOf', { name: member.fullName })}
                            className="h-8 w-auto"
                            value={member.role}
                            onChange={(event) => {
                              const role = event.target.value;
                              void run(
                                () =>
                                  apiFetch(`${base}/members/${member.id}`, {
                                    method: 'PATCH',
                                    body: { role },
                                  }),
                                t('roleUpdated'),
                                reloadMembers,
                              );
                            }}
                          >
                            {[...new Set([member.role, ...assignableRoles(myRole)])].map((role) => (
                              <option key={role} value={role}>
                                {tRoles(role)}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          tRoles(member.role)
                        )}
                      </td>
                      <td className="hidden px-6 py-3 text-muted-foreground md:table-cell">
                        {format.dateTime(new Date(member.joinedAt), { dateStyle: 'medium' })}
                      </td>
                      <td className="px-6 py-3 text-end">
                        {isSelf && !isLastOwner ? (
                          <ConfirmButton
                            variant="ghost"
                            size="sm"
                            title={t('leaveTitle')}
                            description={t('leaveDescription', {
                              organization: organization.legalName,
                            })}
                            confirmLabel={t('leave')}
                            onConfirm={() => {
                              void run(
                                () => apiFetch(`${base}/leave`, { method: 'POST' }),
                                t('left'),
                                () => {
                                  router.replace('/');
                                  router.refresh();
                                },
                              );
                            }}
                          >
                            {t('leave')}
                          </ConfirmButton>
                        ) : !isSelf && canEditMember(member) ? (
                          <ConfirmButton
                            variant="ghost"
                            size="sm"
                            title={t('removeTitle')}
                            description={t('removeDescription', { name: member.fullName })}
                            confirmLabel={t('remove')}
                            onConfirm={() => {
                              void run(
                                () =>
                                  apiFetch(`${base}/members/${member.id}`, { method: 'DELETE' }),
                                t('removed'),
                                reloadMembers,
                              );
                            }}
                          >
                            {t('remove')}
                          </ConfirmButton>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
      </Card>

      {canManage ? (
        <Card>
          <h2 className="text-lg font-semibold">{t('inviteTitle')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('inviteDescription')}</p>
          <InviteForm
            roles={assignableRoles(myRole)}
            onInvite={(values) =>
              run(
                () => apiFetch(`${base}/invitations`, { method: 'POST', body: values }),
                t('invited', { email: values.email }),
                reloadInvitations,
              )
            }
          />
          <h3 className="mt-8 text-sm font-semibold">{t('pending')}</h3>
          {invitations.status === 'success' && invitations.data.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t('noPending')}</p>
          ) : null}
          {invitations.status === 'success' && invitations.data.length > 0 ? (
            <ul className="mt-2 divide-y rounded-md border">
              {invitations.data.map((invitation) => (
                <li
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm"
                  data-testid={`invitation-${invitation.email}`}
                >
                  <div>
                    <span className="font-medium">{invitation.email}</span>{' '}
                    <span className="text-muted-foreground">
                      · {tRoles(invitation.role)} ·{' '}
                      {t('expires', {
                        date: format.dateTime(new Date(invitation.expiresAt), {
                          dateStyle: 'medium',
                        }),
                      })}
                    </span>
                  </div>
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    title={t('revokeTitle')}
                    description={t('revokeDescription', { email: invitation.email })}
                    confirmLabel={t('revoke')}
                    onConfirm={() => {
                      void run(
                        () =>
                          apiFetch(`${base}/invitations/${invitation.id}`, { method: 'DELETE' }),
                        t('revoked'),
                        reloadInvitations,
                      );
                    }}
                  >
                    {t('revoke')}
                  </ConfirmButton>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}

function InviteForm({
  roles,
  onInvite,
}: {
  roles: Role[];
  onInvite: (values: CreateInvitationInput) => Promise<void>;
}) {
  const t = useTranslations('members');
  const tRoles = useTranslations('roles');
  const form = useForm<CreateInvitationInput>({
    resolver: zodResolver(createInvitationSchema),
    defaultValues: { email: '', role: Role.VIEWER },
  });
  const { errors, isSubmitting } = form.formState;

  return (
    <form
      noValidate
      className="mt-4 grid gap-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end"
      onSubmit={(event) =>
        void form.handleSubmit(async (values) => {
          await onInvite(values);
          form.reset({ email: '', role: values.role });
        })(event)
      }
    >
      <FormField label={t('email')} error={errors.email?.message}>
        <Input type="email" autoComplete="off" {...form.register('email')} />
      </FormField>
      <FormField label={t('role')} error={errors.role?.message}>
        <Select {...form.register('role')}>
          {roles.map((role) => (
            <option key={role} value={role}>
              {tRoles(role)}
            </option>
          ))}
        </Select>
      </FormField>
      <Button type="submit" disabled={isSubmitting}>
        {t('sendInvitation')}
      </Button>
    </form>
  );
}
