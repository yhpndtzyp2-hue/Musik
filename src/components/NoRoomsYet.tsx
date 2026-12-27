/** Ehrlicher Zwischenstand, solange es noch keinen Server gibt. Entfällt mit Phase 4. */
export function NoRoomsYet() {
  return (
    <p role="status" className="rounded-knopf bg-papier p-4 font-semibold text-papier-tinte">
      Deine Angaben passen. Spielräume gibt es aber noch nicht, sie werden als Nächstes gebaut.
    </p>
  )
}
