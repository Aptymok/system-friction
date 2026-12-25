import Init
namespace SFI
/-- Boolean abstraction of the eight runtime prerequisite predicates. -/
def eligible (prediction discriminator expected contrary window validation declared verified : Bool) : Bool :=
  prediction && discriminator && expected && contrary && window && validation && declared && verified
/-- Positive event sequence indices in institutional ordering. -/
def preregistered (source observed : Nat) : Prop :=
  0 < source ∧ 0 < observed ∧ source < observed
end SFI
