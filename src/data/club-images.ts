// Official artwork from the Bennett University Clubs and Societies directory.
const illustratedClubs = new Set([
  'verve', 'advaita', 'isac', 'ansh', 'rivaaz', 'bu-gamers', 'silhouette', 'astronomy',
  'pulse', 'nomads', 'cerebrum', 'panache', 'technotix', 'sunset-cinema', 'alexis',
  'comic-anime', 'food-cuisine',
])

export function getClubImage(organizerId: string) {
  return illustratedClubs.has(organizerId) ? `/media/clubs/${organizerId}.jpg` : undefined
}
