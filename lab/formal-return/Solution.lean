import SFIContract
namespace SFI
theorem eligibility_requires_all (p d e c w v l r : Bool) :
  eligible p d e c w v l r = true →
    p = true ∧ d = true ∧ e = true ∧ c = true ∧ w = true ∧ v = true ∧ l = true ∧ r = true := by
  cases p <;> cases d <;> cases e <;> cases c <;> cases w <;> cases v <;> cases l <;> cases r <;>
    decide

theorem no_post_return_preregistration (source observed : Nat) :
  observed ≤ source → ¬ preregistered source observed := by
  intro h hp
  exact Nat.not_lt_of_ge h hp.2.2
end SFI
