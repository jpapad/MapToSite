export default function DemoNotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#faf9f6] p-6 text-center text-neutral-900">
      <p className="text-sm uppercase tracking-[0.2em] text-neutral-500">404</p>
      <h1 className="mt-3 font-display text-3xl font-semibold">
        Η σελίδα δεν είναι διαθέσιμη
      </h1>
      <p className="mt-3 max-w-md text-neutral-600">
        Ίσως ο σύνδεσμος να έχει αλλάξει ή η σελίδα να μην είναι πλέον
        δημοσιευμένη.
      </p>
    </main>
  );
}
