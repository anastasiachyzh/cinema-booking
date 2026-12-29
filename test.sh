# Run from the project root after a Release build.
set -euo pipefail

# Each argument is one answer to a console prompt.
session() {
    output=$(printf '%s\n' "$@" | dotnet bin/Release/net10.0/Biograf.dll)
}

expect_count() {
    local expected=$1 text=$2 actual
    actual=$(grep -Fc -- "$text" <<< "$output" || true)
    if [[ "$actual" != "$expected" ]]; then
        printf 'Expected "%s" on %s line(s), found %s.\n%s\n' "$text" "$expected" "$actual" "$output" >&2
        exit 1
    fi
}

# Browse, book seat 5 for film 1, then view the ticket again.
session 1 2 1 5 3 6
expect_count 3 'Film nummer:'
expect_count 1 'Din billet er bestilt!'
expect_count 2 'Film: Askepot'
expect_count 2 'Sædenummer: 5'

# The same seat can be booked for a different film, but not twice for one film.
session 2 1 2 2 1 2 2 3 2 6
expect_count 1 'Dette sæde er allerede bestilt.'
expect_count 2 'Din billet er bestilt!'
expect_count 1 'Film: Den Lille Havfrue'

# Cancelling a ticket makes the seat available again.
session 2 2 1 4 1 3 2 2 1 6
expect_count 1 'Din billet er afbestilt.'
expect_count 1 'Du har ingen bestillinger.'
expect_count 2 'Din billet er bestilt!'

# Invalid film and seat choices must leave the booking list empty.
session 2 4 2 1 0 2 1 6 2 1 x 3 6
expect_count 1 'Ugyldigt valg.'
expect_count 3 'Ugyldigt sædenummer.'
expect_count 0 'Din billet er bestilt!'
expect_count 1 'Du har ingen bestillinger.'

# An invalid cancellation must leave the original booking intact.
session 2 3 2 4 2 3 6
expect_count 1 'Ugyldigt valg.'
expect_count 0 'Din billet er afbestilt.'
expect_count 2 'Sædenummer: 2'

printf 'All five booking scenarios passed.\n'
