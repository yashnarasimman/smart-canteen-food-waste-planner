from datetime import date

from pydantic import BaseModel, ConfigDict, Field, model_validator


class ItemBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: str = Field(default="General", max_length=80)
    unit: str = Field(default="portion", max_length=30)
    unit_cost: float = Field(default=0, ge=0)
    stock_quantity: int = Field(default=0, ge=0)


class ItemCreate(ItemBase):
    pass


class ItemUpdate(ItemBase):
    pass


class ItemOut(ItemBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class RecordCreate(BaseModel):
    item_id: int
    record_date: date
    prepared: int = Field(ge=0)
    sold: int = Field(ge=0)
    leftover: int | None = Field(default=None, ge=0)
    disposed: int = Field(default=0, ge=0)
    stockout: bool = False

    @model_validator(mode="after")
    def derive_or_validate_balance(self):
        derived = self.prepared - self.sold - self.disposed
        if derived < 0:
            raise ValueError("prepared must be at least sold + disposed")
        if self.leftover is None:
            self.leftover = derived
        elif self.prepared != self.sold + self.leftover + self.disposed:
            raise ValueError("prepared must equal sold + leftover + disposed")
        return self


class RecordOut(RecordCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int


class EventCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    scheduled_for: date
    demand_multiplier: float = Field(default=1.0, ge=0.1, le=5.0)
    status: str = Field(default="planned", pattern="^(planned|cancelled|completed)$")
    notes: str | None = None


class EventOut(EventCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int


class ForecastRequest(BaseModel):
    item_id: int
    horizon: int = Field(default=7, ge=1, le=30)
    method: str = Field(default="auto", pattern="^(auto|rolling|seasonal|random_forest)$")


class SimulationRequest(BaseModel):
    item_id: int
    horizon: int = Field(default=7, ge=1, le=30)
    shortage_penalty: float = Field(default=2.0, ge=0)
    unit_cost: float | None = Field(default=None, ge=0)


class OverrideRequest(BaseModel):
    item_id: int
    forecast_id: int | None = None
    recommended_quantity: int = Field(ge=0)
    approved_quantity: int = Field(ge=0)
    reason: str = Field(min_length=3, max_length=1000)
    manager_name: str | None = Field(default=None, max_length=120)
