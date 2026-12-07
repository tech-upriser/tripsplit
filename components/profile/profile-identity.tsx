'use client'

import { Check, Copy, LoaderCircle, Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { useAuthDialog } from '@/components/auth/auth-dialog-provider'
import { MemberAvatar } from '@/components/shared/member-avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { DashboardUser } from '@/lib/types/dashboard'

export function ProfileIdentity({ fallbackUser }: { fallbackUser: DashboardUser }) {
  const { authUser, userProfile, updateDisplayName } = useAuthDialog()
  const [copied, setCopied] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [nextName, setNextName] = useState('')
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState('')

  const displayName =
    userProfile?.displayName ||
    authUser?.displayName ||
    fallbackUser.displayName
  const tripSplitId = userProfile?.tripSplitId || ''

  async function copyTripSplitId() {
    if (!tripSplitId) return
    try {
      await navigator.clipboard.writeText(tripSplitId)
      setCopied(true)
      toast.success('TripSplit ID copied.')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Could not copy your TripSplit ID.')
    }
  }

  function openEditDialog() {
    setNextName(displayName)
    setEditError('')
    setEditOpen(true)
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const trimmed = nextName.trim()
    if (trimmed.length < 2 || trimmed.length > 80) {
      setEditError('Enter a name between 2 and 80 characters.')
      return
    }
    setSaving(true)
    setEditError('')
    try {
      await updateDisplayName(trimmed)
      setEditOpen(false)
      toast.success('Profile updated.')
    } catch (error) {
      setEditError(error instanceof Error ? error.message : 'Could not update your profile right now.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="profile-title"
      className="flex flex-col gap-5 rounded-[1.75rem] border border-border bg-card p-5 shadow-soft sm:p-7"
      data-testid="profile-identity"
    >
      <div className="flex items-center gap-4">
        <MemberAvatar name={displayName} className="size-16 shrink-0 text-lg ring-0 sm:size-[4.5rem]" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1
            id="profile-title"
            data-testid="profile-name"
            className="truncate font-serif text-[1.75rem] leading-tight font-semibold text-primary sm:text-3xl"
          >
            {displayName}
          </h1>
          {tripSplitId ? (
            <p
              data-testid="profile-tripsplit-id"
              className="w-fit rounded-full bg-secondary px-3 py-1 font-mono text-xs font-semibold text-primary"
            >
              {tripSplitId}
            </p>
          ) : authUser ? (
            <p className="text-xs text-muted-foreground">Assigning your TripSplit ID…</p>
          ) : (
            <p className="text-xs text-muted-foreground">Sign in to claim your unique TripSplit ID</p>
          )}
        </div>
      </div>

      {tripSplitId && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Share your TripSplit ID with friends so they can invite you to trips without ever needing your email address.
        </p>
      )}

      {authUser && (
        <div className="flex flex-wrap gap-2.5">
          {tripSplitId && (
            <Button
              type="button"
              size="lg"
              data-testid="copy-tripsplit-id-button"
              onClick={copyTripSplitId}
            >
              {copied ? <Check data-icon="inline-start" aria-hidden="true" /> : <Copy data-icon="inline-start" aria-hidden="true" />}
              {copied ? 'ID copied' : 'Copy TripSplit ID'}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="lg"
            data-testid="edit-profile-button"
            onClick={openEditDialog}
          >
            <Pencil data-icon="inline-start" aria-hidden="true" />
            Edit profile
          </Button>
        </div>
      )}

      <Dialog open={editOpen} onOpenChange={(open) => { if (!saving) setEditOpen(open) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>
              Update the display name shown to your travel groups. Your TripSplit ID stays fixed so friends can always find you.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="profile-display-name" className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Full display name
              </label>
              <Input
                id="profile-display-name"
                value={nextName}
                onChange={(event) => {
                  setNextName(event.target.value)
                  setEditError('')
                }}
                maxLength={80}
                disabled={saving}
                className="h-11 rounded-xl"
                autoFocus
              />
            </div>
            {tripSplitId && (
              <div className="rounded-xl bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
                TripSplit ID: <span className="font-mono font-semibold text-foreground">{tripSplitId}</span> (permanent)
              </div>
            )}
            {editError && <p role="alert" className="text-xs text-destructive">{editError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={saving} onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
