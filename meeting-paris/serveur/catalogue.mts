// Forme des articles en base. Le catalogue initial est dans netlify/database/migrations/.
export interface Contenu { produit: string; nom: string }
export interface Article {
  id: string
  genre: 'place' | 'pack' | 'produit' | 'rencontre'
  nom: string
  prix: number // centimes
  infos: { texte: string; dessin?: string; famille?: string; contenu?: Contenu[]; tailles?: boolean
    /** Rencontres : AAAA-MM-JJ et HH:MM, heure de Paris. */
    jour?: string; debut?: string; fin?: string; lieu?: string }
}
